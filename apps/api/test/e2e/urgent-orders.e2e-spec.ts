import { BusinessRules } from '../../src/config/business-rules';
import { OrdersService } from '../../src/modules/orders/orders.service';
import { RankingService } from '../../src/modules/ranking/ranking.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

/** An order has no "when": it is just an order, or an urgent one that must start within 24 h, one at a time per client. */
describe('Urgent orders', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });
  afterAll(() => t.close());

  const HOUR = 3600_000;
  const orders = () => t.app.get(OrdersService);
  const orderOf = (id: string) => t.prisma.order.findUniqueOrThrow({ where: { id } });
  const inHours = (h: number) => new Date(Date.now() + h * HOUR);
  /** As if the order had been made 24 h ago. */
  const endUrgency = (id: string) => t.prisma.order.update({ where: { id }, data: { urgentUntil: new Date(Date.now() - 1000) } });
  const notified = (userId: string, type: string) =>
    t.prisma.notification.findMany({ where: { userId, data: { path: ['type'], equals: type } } });

  async function setup() {
    const category = await fx.category();
    const client = await fx.user();
    const pro = await fx.professional(category);
    const addressId = await fx.address(client);
    const as = await t.as(client);
    const create = (extra: object = {}) =>
      as.post('/orders').send({ type: 'OPEN', categoryId: category, addressId, description: 'Cano estourado na cozinha.', ...extra });
    const quote = async (id: string, start: Date) =>
      (await t.as(pro)).post(`/orders/${id}/quotes`).send({ amountCents: 15000, proposedStartDate: start.toISOString() });
    return { category, client, pro, as, create, quote };
  }

  it('an order is normal unless the client marks it as urgent', async () => {
    const { client, pro, create, quote } = await setup();
    const normal = (await create()).body;
    expect(normal.urgentUntil).toBeNull();
    expect((await quote(normal.id, inHours(24 * 20))).status).toBe(201);

    const urgent = (await create({ urgent: true })).body;
    expect(Math.abs(new Date(urgent.urgentUntil).getTime() - inHours(24).getTime())).toBeLessThan(10_000);
    // Everyone nearby is called sooner.
    expect(new Date(urgent.nextStageAt).getTime()).toBeLessThan(Date.now() + BusinessRules.NO_QUOTE_FIRST_STAGE_URGENT_MS + 1000);
    expect((await notified(pro, 'order.available')).map((n) => n.title.split(' de ')[0]).sort()).toEqual(['Novo pedido', 'Pedido urgente']);

    const available = (await (await t.as(pro)).get('/orders/available')).body as { id: string; urgent_until: string | null }[];
    expect(available.find((o) => o.id === urgent.id)?.urgent_until).toBeTruthy();
    expect((await (await t.as(client)).get('/orders')).body.map((o: { urgentUntil: string | null }) => !!o.urgentUntil)).toEqual([
      true,
      false,
    ]);
  });

  it('refuses a quote that starts after the 24 h', async () => {
    const { create, quote } = await setup();
    const { id } = (await create({ urgent: true })).body;
    const late = await quote(id, inHours(25));
    expect(late.status).toBe(400);
    expect(late.body.message).toContain('urgente');
    expect((await quote(id, inHours(23))).status).toBe(201);
  });

  it('one urgent order at a time, even with two taps at once', async () => {
    const { client, as, create } = await setup();
    const sent = await Promise.all([1, 2, 3].map(() => create({ urgent: true })));
    expect(sent.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect((await create()).status).toBe(201);

    const first = sent.find((r) => r.status === 201)!.body.id as string;
    expect((await as.post(`/orders/${first}/cancel`).send({})).status).toBe(201);
    const second = await create({ urgent: true });
    expect(second.status).toBe(201);
    // Another client is not affected, and neither is this one once the 24 h end.
    expect((await (await setup()).create({ urgent: true })).status).toBe(201);
    await endUrgency(second.body.id);
    expect((await create({ urgent: true })).status).toBe(201);
    expect(client).toBeTruthy();
  });

  it('holds the place while the service is booked and frees it when it is done', async () => {
    const { client, as, create, quote } = await setup();
    const { id } = (await create({ urgent: true })).body;
    const booking = await flow.accept(client, (await quote(id, inHours(2))).body.id);
    expect((await create({ urgent: true })).status).toBe(409);
    expect((await as.post(`/bookings/${booking.id}/confirm`)).status).toBe(201);
    expect((await create({ urgent: true })).status).toBe(201);
  });

  it('becomes a normal order when the 24 h end: keeps its quotes, takes any start and tells the client once', async () => {
    const { category, client, create, quote } = await setup();
    const { id } = (await create({ urgent: true })).body;
    expect((await quote(id, inHours(3))).status).toBe(201);
    await endUrgency(id);
    // Already normal before the minute job runs.
    const other = await fx.professional(category);
    await t.prisma.orderVisibility.upsert({
      where: { orderId_professionalId: { orderId: id, professionalId: other } },
      create: { orderId: id, professionalId: other, wave: 1, score: 0 },
      update: {},
    });
    const late = await (
      await t.as(other)
    )
      .post(`/orders/${id}/quotes`)
      .send({ amountCents: 9000, proposedStartDate: inHours(72).toISOString() });
    expect(late.status).toBe(201);

    await orders().processUrgentDeadlines();
    await orders().processUrgentDeadlines();
    expect(await orderOf(id)).toMatchObject({ status: 'NEGOTIATING', urgentUntil: null });
    expect(await t.prisma.quote.count({ where: { orderId: id, status: 'SENT' } })).toBe(2);
    expect(await notified(client, 'order.urgency_ended')).toHaveLength(1);
  });

  it('leaves alone an urgent order that is still in time, booked, or cancelled', async () => {
    const { client, as, create, quote } = await setup();
    const booked = (await create({ urgent: true })).body.id as string;
    await flow.accept(client, (await quote(booked, inHours(2))).body.id);
    await endUrgency(booked);
    const cancelled = (await create({ urgent: true })).body.id as string;
    await as.post(`/orders/${cancelled}/cancel`).send({});
    await endUrgency(cancelled);
    const inTime = (await create({ urgent: true })).body.id as string;
    await orders().processUrgentDeadlines();
    expect((await orderOf(inTime)).urgentUntil).not.toBeNull();
    expect((await orderOf(booked)).status).toBe('CLOSED');
    expect(await notified(client, 'order.urgency_ended')).toHaveLength(0);
  });

  it('a direct urgent order keeps its 24 h when it is opened to everyone', async () => {
    const { client, pro, as, create } = await setup();
    const { id, urgentUntil } = (await create({ type: 'DIRECT', targetProfessionalId: pro, urgent: true })).body;
    expect((await notified(pro, 'order.direct'))[0].title).toContain('urgente');
    expect((await (await t.as(pro)).post(`/orders/${id}/decline`).send({ reason: 'Estou viajando' })).status).toBe(201);
    // Still the client's urgent order: they open it to everyone or cancel it.
    expect((await create({ urgent: true })).status).toBe(409);
    expect((await as.post(`/orders/${id}/open-to-all`)).status).toBe(201);
    const opened = await orderOf(id);
    expect(opened.urgentUntil!.toISOString()).toBe(urgentUntil);
    expect(opened.nextStageAt!.getTime()).toBeLessThan(Date.now() + BusinessRules.NO_QUOTE_FIRST_STAGE_URGENT_MS + 1000);
    expect(client).toBeTruthy();
  });

  it('an urgent direct order has 1 h to be answered, and missing it does not weigh on the response time', async () => {
    const { pro, category, as, create } = await setup();
    const minutesLeft = (o: { expiresAt: string }) => Math.round((new Date(o.expiresAt).getTime() - Date.now()) / 60_000);
    const response = async (id: string) => {
      await t.app.get(RankingService).refreshMetrics();
      return (await t.prisma.professionalMetrics.findUniqueOrThrow({ where: { professionalId: id } })).avgResponseMinutes;
    };
    /** As if the whole deadline had gone by. */
    const missDeadline = async (o: { id: string; createdAt: string; expiresAt: string }) => {
      const back = new Date(o.expiresAt).getTime() - Date.now() + 1000;
      const earlier = (date: string) => new Date(new Date(date).getTime() - back);
      await t.prisma.order.update({ where: { id: o.id }, data: { createdAt: earlier(o.createdAt), expiresAt: earlier(o.expiresAt) } });
      await orders().processDirectDeadlines();
    };

    const urgent = (await create({ type: 'DIRECT', targetProfessionalId: pro, urgent: true })).body;
    expect(minutesLeft(urgent)).toBe(60);
    expect((await notified(pro, 'order.direct'))[0].body).toContain('1 h');
    await missDeadline(urgent);
    expect(await orderOf(urgent.id)).toMatchObject({ status: 'EXPIRED', deadlineMissedAt: expect.any(Date) });
    expect(await response(pro)).toBeNull();
    expect((await as.post(`/orders/${urgent.id}/open-to-all`)).status).toBe(201);
    expect((await orderOf(urgent.id)).urgentUntil).not.toBeNull();

    const other = await fx.professional(category);
    const normal = (await create({ type: 'DIRECT', targetProfessionalId: other })).body;
    expect(minutesLeft(normal)).toBe(240);
    await missDeadline(normal);
    expect(await response(other)).toBe(BusinessRules.MISSED_DIRECT_DEADLINE_MINUTES);
  });

  it('is still urgent, inside the same 24 h, when the professional cancels or does not come', async () => {
    const { client, pro, create, quote } = await setup();
    const { id, urgentUntil } = (await create({ urgent: true })).body;
    const booking = await flow.accept(client, (await quote(id, inHours(2))).body.id);
    expect((await (await t.as(pro)).post(`/bookings/${booking.id}/cancel`).send({ reason: 'Carro quebrou' })).status).toBe(201);
    const reopened = await orderOf(id);
    expect(reopened.status).toBe('OPEN');
    expect(reopened.urgentUntil!.toISOString()).toBe(urgentUntil);
    expect(reopened.nextStageAt!.getTime()).toBeLessThan(Date.now() + BusinessRules.NO_QUOTE_FIRST_STAGE_URGENT_MS + 1000);
  });

  describe('a quote whose start passed', () => {
    const passStart = (id: string) => t.prisma.quote.update({ where: { id }, data: { proposedStartDate: new Date(Date.now() - 1000) } });

    it('cannot be accepted, before and after the minute job, and the professional sends another time', async () => {
      const { client, pro, as, create, quote } = await setup();
      const { id } = (await create()).body;
      const first = (await quote(id, inHours(1))).body;
      await passStart(first.id);
      for (const step of [() => Promise.resolve(), () => orders().processPassedStarts()]) {
        await step();
        const refused = await as.post(`/quotes/${first.id}/accept`);
        expect(refused.status).toBe(400);
        expect(refused.body.message).toContain('já passou');
      }
      // The order waits for others again, and the professional sees it as one they can quote.
      expect(await orderOf(id)).toMatchObject({ status: 'OPEN', nextStageAt: expect.any(Date) });
      expect(await notified(pro, 'quote.start_passed')).toHaveLength(1);
      const asPro = await t.as(pro);
      expect((await asPro.get('/orders/available')).body.map((o: { id: string }) => o.id)).toContain(id);
      expect((await asPro.get(`/orders/${id}`)).body.myQuote).toBeNull();

      const again = await quote(id, inHours(5));
      expect(again.status).toBe(201);
      expect(again.body).toMatchObject({ id: first.id, status: 'SENT', createdAt: first.createdAt });
      expect((await quote(id, inHours(6))).status).toBe(409);
      await orders().processPassedStarts();
      expect((await flow.accept(client, first.id)).status).toBe('SCHEDULED');
      expect(await notified(pro, 'quote.start_passed')).toHaveLength(1);
    });

    it('leaves the other quotes of the order alone and frees its place', async () => {
      const { category, client, create, quote } = await setup();
      const other = await fx.professional(category);
      const { id } = (await create()).body;
      const passed = (await quote(id, inHours(1))).body.id as string;
      const good = await flow.quote(other, id);
      await passStart(passed);
      await orders().processPassedStarts();
      expect((await orderOf(id)).status).toBe('NEGOTIATING');
      expect((await (await t.as(client)).get('/orders')).body[0]._count.quotes).toBe(1);
      expect((await flow.accept(client, good.id)).status).toBe('SCHEDULED');
    });

    it('in a direct order gives that professional a new deadline, to send another time or refuse', async () => {
      const { pro, create, quote } = await setup();
      const direct = async () => {
        const { id } = (await create({ type: 'DIRECT', targetProfessionalId: pro })).body;
        await passStart((await quote(id, inHours(1))).body.id);
        await orders().processPassedStarts();
        await orders().processDirectDeadlines();
        const order = await orderOf(id);
        expect(order.status).toBe('OPEN');
        expect(order.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 3 * HOUR);
        return id;
      };
      const refused = await direct();
      expect((await (await t.as(pro)).post(`/orders/${refused}/decline`).send({ reason: 'Não consigo mais' })).status).toBe(201);

      const silent = await direct();
      await t.prisma.order.update({ where: { id: silent }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await orders().processDirectDeadlines();
      expect((await orderOf(silent)).status).toBe('EXPIRED');
    });
  });
});
