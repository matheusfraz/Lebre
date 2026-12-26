import { randomUUID } from 'node:crypto';
import { BookingsService } from '../../src/modules/bookings/bookings.service';
import { OrdersService } from '../../src/modules/orders/orders.service';
import { RankingService } from '../../src/modules/ranking/ranking.service';
import { RealtimeService } from '../../src/realtime/realtime.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

/** Two people acting at the same moment, orders that come back, and what each side may read of them. */
describe('Orders and quotes under pressure', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });
  afterAll(() => t.close());
  afterEach(() => jest.restoreAllMocks());

  const HOUR = 3600_000;
  const orderOf = (id: string) => t.prisma.order.findUniqueOrThrow({ where: { id } });
  const notified = (userId: string, type: string, orderId?: string) =>
    t.prisma.notification.count({
      where: {
        userId,
        AND: [{ data: { path: ['type'], equals: type } }, ...(orderId ? [{ data: { path: ['orderId'], equals: orderId } }] : [])],
      },
    });

  async function openOrder() {
    const category = await fx.category();
    const client = await fx.user();
    const pro = await fx.professional(category);
    const order = await flow.openOrder(client, category, await fx.address(client));
    return { category, client, pro, order };
  }

  async function directOrder() {
    const category = await fx.category();
    const client = await fx.user();
    const pro = await fx.professional(category);
    const res = await (await t.as(client)).post('/orders').send({
      type: 'DIRECT',
      targetProfessionalId: pro,
      categoryId: category,
      addressId: await fx.address(client),
      description: 'Trocar o chuveiro do banheiro.',
    });
    expect(res.status).toBe(201);
    return { category, client, pro, id: res.body.id as string };
  }

  /** Holds the order while `act` runs, so its requests wait in line, then lets them go in the order they came. */
  async function inLine(orderId: string, act: (() => Promise<unknown>)[]) {
    const waiting: Promise<unknown>[] = [];
    await t.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT 1 FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      for (const request of act) {
        waiting.push(request());
        await new Promise((r) => setTimeout(r, 300));
      }
    });
    return Promise.all(waiting) as Promise<{ status: number }[]>;
  }

  it('a quote withdrawn or rejected a moment before the accept is not booked', async () => {
    for (const action of ['withdraw', 'reject'] as const) {
      const { client, pro, order } = await openOrder();
      const quote = await flow.quote(pro, order.id);
      const [asClient, by] = [await t.as(client), await t.as(action === 'withdraw' ? pro : client)];
      const [closed, accepted] = await inLine(order.id, [
        async () => by.post(`/quotes/${quote.id}/${action}`),
        async () => asClient.post(`/quotes/${quote.id}/accept`),
      ]);
      expect(closed.status).toBe(201);
      expect(accepted.status).toBe(400);
      expect(await t.prisma.booking.count({ where: { orderId: order.id } })).toBe(0);
    }
  });

  describe('with the 5 places taken and none that will do', () => {
    async function fullOrder() {
      const category = await fx.category();
      const client = await fx.user();
      const quoted: string[] = [];
      for (let i = 0; i < 5; i++) quoted.push(await fx.professional(category));
      const late = await fx.professional(category);
      const order = await flow.openOrder(client, category, await fx.address(client));
      const quotes: string[] = [];
      for (const pro of quoted) quotes.push((await flow.quote(pro, order.id)).id);
      return { category, client, quoted, late, order, quotes };
    }

    it('the client refuses them all at once and the order goes to the others', async () => {
      const { category, client, quoted, late, order, quotes } = await fullOrder();
      const newcomer = await fx.professional(category);
      expect(await notified(late, 'order.available', order.id)).toBe(1);
      expect((await (await t.as(client)).post(`/orders/${order.id}/quotes/dismiss`)).body).toEqual({ dismissed: 5 });

      expect(await t.prisma.quote.count({ where: { id: { in: quotes }, status: 'REJECTED' } })).toBe(5);
      const after = await orderOf(order.id);
      expect(after).toMatchObject({ status: 'OPEN', noQuoteStage: 0, currentWave: 2 });
      expect(after.nextStageAt!.getTime()).toBeGreaterThan(Date.now() + HOUR);

      // Who found it full is told again and can quote; who was refused is not told and cannot.
      expect(await notified(late, 'order.available', order.id)).toBe(2);
      expect(await notified(newcomer, 'order.available', order.id)).toBe(1);
      for (const pro of quoted) {
        expect(await notified(pro, 'order.available', order.id)).toBe(1);
        expect((await (await t.as(pro)).get('/orders/available')).body.map((o: { id: string }) => o.id)).not.toContain(order.id);
      }
      await flow.quote(late, order.id);
      expect((await orderOf(order.id)).status).toBe('NEGOTIATING');
      expect(await t.prisma.message.count({ where: { orderId: order.id, event: 'QUOTE_REJECTED' } })).toBe(5);
    });

    it('is only for the client, on an open order with every place taken', async () => {
      const { client, quoted, order, quotes } = await fullOrder();
      expect((await (await t.as(quoted[0])).post(`/orders/${order.id}/quotes/dismiss`)).status).toBe(403);
      await (await t.as(quoted[0])).post(`/quotes/${quotes[0]}/withdraw`);
      expect((await (await t.as(client)).post(`/orders/${order.id}/quotes/dismiss`)).status).toBe(400);
      expect(await t.prisma.quote.count({ where: { orderId: order.id, status: 'SENT' } })).toBe(4);
    });

    it('does not undo a quote accepted a moment before', async () => {
      const { client, order, quotes } = await fullOrder();
      const asClient = await t.as(client);
      const [accepted, dismissed] = await inLine(order.id, [
        async () => asClient.post(`/quotes/${quotes[0]}/accept`),
        async () => asClient.post(`/orders/${order.id}/quotes/dismiss`),
      ]);
      expect([accepted.status, dismissed.status]).toEqual([201, 400]);
      expect((await orderOf(order.id)).status).toBe('CLOSED');
    });
  });

  it('a renewed order rings again the professionals who can quote it, not who refused it', async () => {
    const { client, pro, order } = await openOrder();
    expect(await notified(pro, 'order.available', order.id)).toBe(1);
    await t.prisma.order.update({ where: { id: order.id }, data: { status: 'EXPIRED', nextStageAt: null } });
    expect((await (await t.as(client)).post(`/orders/${order.id}/renew`)).status).toBe(201);
    expect(await notified(pro, 'order.available', order.id)).toBe(2);
    // The second wave of the same round does not ring who the first one rang.
    await t.prisma.order.update({ where: { id: order.id }, data: { waveStartedAt: new Date(Date.now() - 3 * HOUR) } });
    await t.prisma.orderVisibility.updateMany({
      where: { orderId: order.id },
      data: { releasedAt: new Date(Date.now() - 3 * HOUR + 1000) },
    });
    await t.app.get(OrdersService).processSecondWave();
    expect(await notified(pro, 'order.available', order.id)).toBe(2);

    const direct = await directOrder();
    expect((await (await t.as(direct.pro)).post(`/orders/${direct.id}/decline`).send({ reason: 'Estou viajando' })).status).toBe(201);
    expect((await (await t.as(direct.client)).post(`/orders/${direct.id}/open-to-all`)).status).toBe(201);
    expect(await notified(direct.pro, 'order.available', direct.id)).toBe(0);
  });

  it('after a missed service the others are rung again, and the one who missed it is not', async () => {
    const { category, client, pro, order } = await openOrder();
    const other = await fx.professional(category);
    await t.prisma.orderVisibility.create({ data: { orderId: order.id, professionalId: other, wave: 1, score: 0 } });
    const refused = await flow.quote(other, order.id);
    const quote = await flow.quote(pro, order.id);
    const booking = await flow.accept(client, quote.id);
    await t.prisma.booking.update({ where: { id: booking.id }, data: { scheduledStart: new Date(Date.now() - HOUR) } });
    expect((await (await t.as(client)).post(`/bookings/${booking.id}/incidents`).send({ type: 'NO_SHOW' })).status).toBe(201);
    expect(await notified(other, 'order.available', order.id)).toBe(1);
    expect(await notified(pro, 'order.available', order.id)).toBe(1);
    // The quote from before the new release does not count as an answer given before it arrived.
    await t.prisma.quote.update({ where: { id: refused.id }, data: { createdAt: new Date(Date.now() - 10 * HOUR) } });
    await t.app.get(RankingService).refreshMetrics();
    const metrics = await t.prisma.professionalMetrics.findUniqueOrThrow({ where: { professionalId: other } });
    expect(metrics.avgResponseMinutes).toBeNull();

    // Both sides read that this accepted quote ended in a missed service.
    const [listed] = (await (await t.as(client)).get(`/orders/${order.id}/quotes`)).body.filter((q: { id: string }) => q.id === quote.id);
    expect(listed.booking).toEqual({ status: 'NO_SHOW' });
    const asPro = await t.as(pro);
    expect((await asPro.get('/quotes/mine')).body[0].booking).toEqual({ status: 'NO_SHOW' });
    expect((await asPro.get(`/orders/${order.id}`)).body.myQuote).toMatchObject({ status: 'ACCEPTED', booking: { status: 'NO_SHOW' } });
  });

  it('professionals are told live about an order only once it is saved', async () => {
    const category = await fx.category();
    const client = await fx.user();
    const pro = await fx.professional(category);
    let open = 0;
    const transaction = t.prisma.$transaction.bind(t.prisma) as (...args: unknown[]) => Promise<unknown>;
    jest.spyOn(t.prisma, '$transaction').mockImplementation(async (...args: unknown[]) => {
      open++;
      return transaction(...args).finally(() => open--);
    });
    const seen: number[] = [];
    jest.spyOn(t.app.get(RealtimeService), 'emitToUsers').mockImplementation((users, event) => {
      if (event === 'order.available' && users.includes(pro)) seen.push(open);
    });
    await flow.openOrder(client, category, await fx.address(client));
    expect(seen).toEqual([0]);
  });

  it('who refused a direct order, and why, stays between the two once it is open to everyone', async () => {
    const { category, client, pro, id } = await directOrder();
    const other = await fx.professional(category);
    await (await t.as(pro)).post(`/orders/${id}/decline`).send({ reason: 'Estou de mudança' });
    await (await t.as(client)).post(`/orders/${id}/open-to-all`);
    const hidden = { declinedAt: null, declineReason: null, targetProfessional: null, targetProfessionalId: null, deadlineMissedAt: null };
    expect((await (await t.as(other)).get(`/orders/${id}`)).body).toMatchObject(hidden);
    for (const user of [client, pro])
      expect((await (await t.as(user)).get(`/orders/${id}`)).body).toMatchObject({
        declineReason: 'Estou de mudança',
        targetProfessionalId: pro,
      });
  });

  it('asking twice to be told about a professional keeps one request', async () => {
    const { client, order } = await openOrder();
    const as = await t.as(client);
    const [first, second] = [await as.post(`/orders/${order.id}/demand-alert`), await as.post(`/orders/${order.id}/demand-alert`)];
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(second.body.id).toBe(first.body.id);
    expect(await t.prisma.demandAlert.count({ where: { clientId: client } })).toBe(1);
  });

  it('a quote sent while the last slot fills is paused like the others', async () => {
    const { category, client, pro, order } = await openOrder();
    for (let i = 0; i < 2; i++) {
      const o = await flow.openOrder(client, category, await fx.address(client));
      await flow.accept(client, (await flow.quote(pro, o.id)).id);
    }
    const last = await flow.quote(pro, order.id);
    const next = await flow.openOrder(client, category, await fx.address(client));
    const [asClient, asPro] = [await t.as(client), await t.as(pro)];
    await Promise.all([
      asClient.post(`/quotes/${last.id}/accept`),
      asPro
        .post(`/orders/${next.id}/quotes`)
        .send({ amountCents: 9000, proposedStartDate: new Date(Date.now() + 48 * HOUR).toISOString() }),
    ]);
    expect((await t.prisma.professionalProfile.findUniqueOrThrow({ where: { userId: pro } })).status).toBe('BUSY');
    expect(await t.prisma.quote.count({ where: { professionalId: pro, status: 'SENT' } })).toBe(0);
  });

  describe('service jobs', () => {
    const bookings = () => t.app.get(BookingsService);

    async function booked(start: Date, createdAt = new Date(Date.now() - 72 * HOUR)) {
      const { client, pro, order } = await openOrder();
      const booking = await flow.accept(client, (await flow.quote(pro, order.id)).id);
      await t.prisma.booking.update({ where: { id: booking.id }, data: { scheduledStart: start, createdAt } });
      return { client, pro, id: booking.id, orderId: order.id };
    }

    it('one service that fails does not hold the automatic completion of the others', async () => {
      const [a, b] = [await booked(new Date()), await booked(new Date())];
      await t.prisma.booking.updateMany({
        where: { id: { in: [a.id, b.id] } },
        data: { completedByProAt: new Date(Date.now() - 8 * 24 * HOUR) },
      });
      const service = bookings();
      const lock = service['lockBooking'].bind(service);
      jest.spyOn(service as never, 'lockBooking').mockImplementation(((id: string, tx: never) => {
        if (id === a.id) throw new Error(`broken ${randomUUID()}`);
        return lock(id, tx);
      }) as never);
      await service.processAutoComplete();
      expect((await orderOf(b.orderId)).status).toBe('COMPLETED');
      expect((await orderOf(a.orderId)).status).not.toBe('COMPLETED');
    });

    it('a reminder goes out once, even if the hourly job was late or ran twice', async () => {
      const [soon, late, fresh] = [
        await booked(new Date(Date.now() + 22.5 * HOUR)),
        await booked(new Date(Date.now() - 2.5 * HOUR)),
        await booked(new Date(Date.now() + 22.5 * HOUR), new Date()),
      ];
      await bookings().processReminders();
      await bookings().processReminders();
      expect(await notified(soon.client, 'booking.reminder')).toBe(1);
      expect(await notified(soon.pro, 'booking.reminder')).toBe(1);
      expect(await notified(late.client, 'booking.reminder')).toBe(1);
      // Booked less than a day before: there is no "tomorrow" to remind of.
      expect(await notified(fresh.client, 'booking.reminder')).toBe(0);
    });
  });
});
