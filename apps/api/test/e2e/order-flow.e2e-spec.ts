import { OrdersService } from '../../src/modules/orders/orders.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow, inDays } from '../support/fixtures';

/** The whole path of an order, through the API only: order → quotes → accept → service → completion → reviews. */
describe('Order flow', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });

  afterAll(() => t.close());

  const db = () => t.prisma;

  it('goes from order to reviews', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client, 'Rua das Acácias, 45');
    const pro = await fx.professional(category, 'Escolhido');
    const rival = await fx.professional(category, 'Rival');

    // 1. The client creates an open order; it reaches the professionals of the category nearby.
    const order = await flow.openOrder(client, category, address);
    expect(order.status).toBe('OPEN');
    const available = await (await t.as(pro)).get('/orders/available');
    expect(available.body.map((o: { id: string }) => o.id)).toContain(order.id);

    // 2. Before a quote is accepted the professional sees only the neighborhood.
    const preview = await (await t.as(pro)).get(`/orders/${order.id}`);
    expect(preview.body.address).toEqual({ neighborhood: 'Centro', city: 'Leopoldina' });

    // 3. Two quotes: the order is now negotiating, the chat exists, the order leaves the available list.
    const quote = await flow.quote(pro, order.id, 35_000);
    const rivalQuote = await flow.quote(rival, order.id, 42_000);
    expect((await db().order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('NEGOTIATING');
    const quotes = await (await t.as(client)).get(`/orders/${order.id}/quotes`);
    expect(quotes.body.map((q: { amountCents: number }) => q.amountCents)).toEqual([35_000, 42_000]);
    expect(await db().conversation.count({ where: { clientId: client, professionalId: { in: [pro, rival] } } })).toBe(2);
    const again = await (await t.as(pro)).get('/orders/available');
    expect(again.body.map((o: { id: string }) => o.id)).not.toContain(order.id);

    // 4. A professional quotes only once.
    const duplicate = await (
      await t.as(pro)
    )
      .post(`/orders/${order.id}/quotes`)
      .send({ amountCents: 30_000, proposedStartDate: inDays(3).toISOString() });
    expect(duplicate.status).toBe(409);

    // 5. The client accepts one quote: booking created, order closed, the other quote rejected.
    const booking = await flow.accept(client, quote.id);
    expect(booking.status).toBe('SCHEDULED');
    expect((await db().order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('CLOSED');
    expect((await db().quote.findUniqueOrThrow({ where: { id: quote.id } })).status).toBe('ACCEPTED');
    expect((await db().quote.findUniqueOrThrow({ where: { id: rivalQuote.id } })).status).toBe('REJECTED');
    expect((await (await t.as(client)).post(`/quotes/${rivalQuote.id}/accept`)).status).toBe(400);

    // 6. The chosen professional now sees the full address; the booking links to the chat with a service card.
    const full = await (await t.as(pro)).get(`/orders/${order.id}`);
    expect(full.body.address.text).toBe('Rua das Acácias, 45');
    const details = await (await t.as(pro)).get(`/bookings/${booking.id}`);
    expect(details.body.conversationId).toEqual(expect.any(String));
    expect(await db().message.count({ where: { bookingId: booking.id } })).toBe(1);

    // 7. Service: start → done (by the professional) → confirmed (by the client).
    const proAgent = await t.as(pro);
    expect((await proAgent.post(`/bookings/${booking.id}/start`)).body.status).toBe('IN_PROGRESS');
    expect((await db().order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('IN_PROGRESS');
    expect((await proAgent.post(`/bookings/${booking.id}/start`)).status).toBe(409);
    expect((await proAgent.post(`/bookings/${booking.id}/done`)).body.completedByProAt).toEqual(expect.any(String));
    const confirmed = await (await t.as(client)).post(`/bookings/${booking.id}/confirm`);
    expect(confirmed.status).toBe(201);
    expect(confirmed.body.status).toBe('COMPLETED');
    expect((await db().order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('COMPLETED');
    expect((await db().professionalProfile.findUniqueOrThrow({ where: { userId: pro } })).status).toBe('AVAILABLE');

    // 8. Reviews: one per side, each about the other side.
    const clientReview = await (await t.as(client)).post(`/bookings/${booking.id}/reviews`).send({ stars: 5, comment: 'Ótimo serviço' });
    expect(clientReview.status).toBe(201);
    expect(clientReview.body.targetId).toBe(pro);
    const proReview = await (await t.as(pro)).post(`/bookings/${booking.id}/reviews`).send({ stars: 4 });
    expect(proReview.status).toBe(201);
    expect(proReview.body.targetId).toBe(client);
    expect((await (await t.as(client)).post(`/bookings/${booking.id}/reviews`).send({ stars: 1 })).status).toBe(409);

    const reviews = await (await t.as(rival)).get(`/users/${pro}/reviews`);
    expect(reviews.body).toEqual([expect.objectContaining({ stars: 5, comment: 'Ótimo serviço' })]);
  });

  it('a direct order whose only quote is rejected or withdrawn stops waiting: the client opens it to everyone or cancels', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const as = await t.as(client);
    const status = async (id: string) => (await t.prisma.order.findUniqueOrThrow({ where: { id } })).status;
    const direct = async (professionalId: string) => {
      const res = await as.post('/orders').send({
        type: 'DIRECT',
        targetProfessionalId: professionalId,
        categoryId: category,
        addressId: address,
        description: 'Trocar o chuveiro do banheiro.',
        urgency: 'WITHIN_7D',
      });
      expect(res.status).toBe(201);
      return (res.body as { id: string }).id;
    };

    const pro = await fx.professional(category);
    const first = await direct(pro);
    expect((await as.post(`/quotes/${(await flow.quote(pro, first)).id}/reject`)).status).toBe(201);
    expect(await status(first)).toBe('EXPIRED');
    expect((await as.post(`/orders/${first}/open-to-all`)).status).toBe(201);
    expect(await status(first)).toBe('OPEN');

    // It no longer blocks another order to the same professional.
    const second = await direct(pro);
    const quote = await flow.quote(pro, second);
    expect((await (await t.as(pro)).post(`/quotes/${quote.id}/withdraw`)).status).toBe(201);
    expect(await status(second)).toBe('EXPIRED');
    expect((await as.post(`/orders/${second}/cancel`).send({ reason: 'Desisti' })).status).toBe(201);

    // One left waiting without a deadline by the old rule is freed by the minute job; one still waiting is not touched.
    const third = await direct(pro);
    await as.post(`/quotes/${(await flow.quote(pro, third)).id}/reject`);
    await t.prisma.order.update({ where: { id: third }, data: { status: 'OPEN' } });
    const waiting = await direct(await fx.professional(category));
    await t.app.get(OrdersService).processDirectDeadlines();
    expect(await status(third)).toBe('EXPIRED');
    expect(await status(waiting)).toBe('OPEN');
  });

  it('the minute job leaves alone an order that was answered or cancelled while it was running', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category);
    const as = await t.as(client);
    const past = new Date(Date.now() - 60_000);
    const base = { categoryId: category, addressId: address, description: 'Trocar o chuveiro do banheiro.', urgency: 'WITHIN_7D' };
    const service = t.app.get(OrdersService);
    /** Changes the order after the job has already picked it, before the job gets to write it. */
    const meanwhile = async (id: string, status: 'NEGOTIATING' | 'CANCELLED', job: () => Promise<number>) => {
      let running: Promise<number> | undefined;
      await t.prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
        running = job();
        await new Promise((resolve) => setTimeout(resolve, 500));
        await tx.order.update({ where: { id }, data: { status } });
      });
      await running;
      return (await t.prisma.order.findUniqueOrThrow({ where: { id } })).status;
    };

    const direct = (await as.post('/orders').send({ ...base, type: 'DIRECT', targetProfessionalId: pro })).body.id as string;
    await t.prisma.order.update({ where: { id: direct }, data: { expiresAt: past } });
    expect(await meanwhile(direct, 'NEGOTIATING', () => service.processDirectDeadlines())).toBe('NEGOTIATING');

    const open = (await as.post('/orders').send({ ...base, type: 'OPEN' })).body.id as string;
    await t.prisma.order.update({ where: { id: open }, data: { noQuoteStage: 2, nextStageAt: past } });
    expect(await meanwhile(open, 'CANCELLED', () => service.processNoQuoteStages())).toBe('CANCELLED');
  });

  it('withdrawing the only quote puts the order back to open', async () => {
    const category = await fx.category();
    const client = await fx.user();
    const pro = await fx.professional(category);
    const order = await flow.openOrder(client, category, await fx.address(client));
    const quote = await flow.quote(pro, order.id);

    const res = await (await t.as(pro)).post(`/quotes/${quote.id}/withdraw`);
    expect(res.body.status).toBe('WITHDRAWN');
    expect((await db().order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('OPEN');
    // A withdrawn quote cannot be accepted.
    expect((await (await t.as(client)).post(`/quotes/${quote.id}/accept`)).status).toBe(400);
  });

  describe('cancellation', () => {
    it('the client cancels an order still negotiating: quotes are rejected and nobody can quote it', async () => {
      const category = await fx.category();
      const client = await fx.user();
      const pro = await fx.professional(category);
      const late = await fx.professional(category);
      const order = await flow.openOrder(client, category, await fx.address(client));
      const quote = await flow.quote(pro, order.id);

      const res = await (await t.as(client)).post(`/orders/${order.id}/cancel`);
      expect(res.status).toBe(201);
      expect(res.body.status).toBe('CANCELLED');
      expect((await db().quote.findUniqueOrThrow({ where: { id: quote.id } })).status).toBe('REJECTED');

      const lateQuote = await (
        await t.as(late)
      )
        .post(`/orders/${order.id}/quotes`)
        .send({ amountCents: 20_000, proposedStartDate: inDays(1).toISOString() });
      expect(lateQuote.status).toBe(400);
      expect((await (await t.as(client)).post(`/quotes/${quote.id}/accept`)).status).toBe(400);
      expect((await (await t.as(client)).post(`/orders/${order.id}/cancel`)).status).toBe(400);
    });

    it('the client cancels a booked service: order cancelled, counted in their history, only the professional reviews', async () => {
      const category = await fx.category();
      const client = await fx.user();
      const pro = await fx.professional(category);
      const address = await fx.address(client);
      const { order, booking } = await flow.booking(client, pro, category, address);

      const res = await (await t.as(client)).post(`/bookings/${booking.id}/cancel`).send({ reason: 'Precisei viajar' });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ status: 'CANCELLED', cancelledById: client, cancelReason: 'Precisei viajar' });
      expect((await db().order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('CANCELLED');
      expect(await db().notification.count({ where: { userId: pro, data: { path: ['type'], equals: 'booking.cancelled' } } })).toBe(1);

      // The professional no longer sees the client's full address.
      const afterCancel = await (await t.as(pro)).get(`/orders/${order.id}`);
      expect(afterCancel.status).toBe(200);
      expect(afterCancel.body.address).toEqual({ neighborhood: 'Centro', city: 'Leopoldina' });

      // The slot is free again and the professional can be booked once more.
      expect((await db().professionalProfile.findUniqueOrThrow({ where: { userId: pro } })).status).toBe('AVAILABLE');

      // Reviews: the professional may review the client; the client may not review.
      expect((await (await t.as(client)).post(`/bookings/${booking.id}/reviews`).send({ stars: 1 })).status).toBe(400);
      // A client is rated with stars only.
      expect(
        (await (await t.as(pro)).post(`/bookings/${booking.id}/reviews`).send({ stars: 2, comment: 'Cancelou em cima da hora' })).status,
      ).toBe(400);
      const proReview = await (await t.as(pro)).post(`/bookings/${booking.id}/reviews`).send({ stars: 2 });
      expect(proReview.status).toBe(201);
      expect(proReview.body).toMatchObject({ targetId: client, about: 'CLIENT', comment: null });

      // Professionals see the cancellation with the client's next order.
      const next = await flow.openOrder(client, category, address);
      const seen = await (await t.as(pro)).get(`/orders/${next.id}`);
      expect(seen.body.clientCancellations).toBe(1);

      // A cancelled booking cannot move on.
      expect((await (await t.as(pro)).post(`/bookings/${booking.id}/start`)).status).toBe(409);
      expect((await (await t.as(client)).post(`/bookings/${booking.id}/confirm`)).status).toBe(409);
    });

    it('the professional cancels a booked service: the order opens again and nobody reviews', async () => {
      const category = await fx.category();
      const client = await fx.user();
      const pro = await fx.professional(category);
      const other = await fx.professional(category);
      const { order, booking } = await flow.booking(client, pro, category, await fx.address(client));

      const res = await (await t.as(pro)).post(`/bookings/${booking.id}/cancel`).send({ reason: 'Fiquei doente' });
      expect(res.status).toBe(201);
      expect(res.body.cancelledById).toBe(pro);
      const reopened = await db().order.findUniqueOrThrow({ where: { id: order.id } });
      expect(reopened).toMatchObject({ status: 'OPEN', type: 'OPEN' });
      // The order is open again: the professional who cancelled is back to the neighborhood only.
      const afterCancel = await (await t.as(pro)).get(`/orders/${order.id}`);
      expect(afterCancel.body.address).toEqual({ neighborhood: 'Centro', city: 'Leopoldina' });
      expect(await db().notification.count({ where: { userId: client, data: { path: ['type'], equals: 'booking.cancelled' } } })).toBe(1);

      for (const user of [client, pro]) {
        expect((await (await t.as(user)).post(`/bookings/${booking.id}/reviews`).send({ stars: 3 })).status).toBe(400);
      }
      // A client cancellation history is not affected.
      const seen = await (await t.as(other)).get(`/orders/${order.id}`);
      expect(seen.body.clientCancellations).toBe(0);
    });

    it('a service already started cannot be cancelled', async () => {
      const category = await fx.category();
      const client = await fx.user();
      const pro = await fx.professional(category);
      const { booking } = await flow.booking(client, pro, category, await fx.address(client));
      expect((await (await t.as(pro)).post(`/bookings/${booking.id}/start`)).status).toBe(201);

      for (const user of [client, pro]) {
        expect((await (await t.as(user)).post(`/bookings/${booking.id}/cancel`).send({ reason: 'Desisti' })).status).toBe(409);
      }
      expect((await db().booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('IN_PROGRESS');
    });

    it('a cancellation needs a reason', async () => {
      const category = await fx.category();
      const client = await fx.user();
      const pro = await fx.professional(category);
      const { booking } = await flow.booking(client, pro, category, await fx.address(client));
      expect((await (await t.as(client)).post(`/bookings/${booking.id}/cancel`).send({})).status).toBe(400);
      expect((await db().booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('SCHEDULED');
    });
  });

  it('a direct order between two professionals is in the list of the one who got it, before newer open orders', async () => {
    const category = await fx.category();
    const [sender, pro, client] = [
      await fx.professional(category, 'Quem pede'),
      await fx.professional(category, 'Quem recebe'),
      await fx.user(),
    ];
    const address = await fx.address(sender);
    const sent = await (await t.as(sender)).post('/orders').send({
      type: 'DIRECT',
      targetProfessionalId: pro,
      categoryId: category,
      addressId: address,
      description: 'Preciso de ajuda com um serviço em casa.',
      urgency: 'WITHIN_7D',
    });
    expect(sent.status).toBe(201);
    const open = await flow.openOrder(client, category, await fx.address(client));

    const { body } = await (await t.as(pro)).get('/orders/available');
    expect(body.map((o: { id: string; type: string }) => [o.id, o.type])).toEqual([
      [sent.body.id, 'DIRECT'],
      [open.id, 'OPEN'],
    ]);
    // Only the open one reaches the sender as a professional; their own order is not work for them.
    const own = await (await t.as(sender)).get('/orders/available');
    expect(own.body.map((o: { id: string }) => o.id)).toEqual([open.id]);
  });

  describe('reopened orders', () => {
    const HOUR = 3_600_000;
    const ago = (hours: number) => new Date(Date.now() - hours * HOUR);
    const availableTo = async (pro: string) =>
      ((await (await t.as(pro)).get('/orders/available')).body as { id: string }[]).map((o) => o.id);
    const sendQuote = async (pro: string, orderId: string) =>
      (await t.as(pro))
        .post(`/orders/${orderId}/quotes`)
        .send({ amountCents: 30_000, message: 'Posso ir amanhã.', proposedStartDate: inDays(3).toISOString() });

    it('a renewed order gets its first wave again: the second wave waits 2 h from the renewal', async () => {
      const category = await fx.category();
      const client = await fx.user();
      await fx.professional(category);
      const order = await flow.openOrder(client, category, await fx.address(client));
      // Expired days ago without quotes.
      await db().order.update({
        where: { id: order.id },
        data: { status: 'EXPIRED', noQuoteStage: 3, nextStageAt: null, createdAt: ago(80), waveStartedAt: ago(80) },
      });

      expect((await (await t.as(client)).post(`/orders/${order.id}/renew`)).status).toBe(201);
      await t.app.get(OrdersService).processSecondWave();
      expect((await db().order.findUniqueOrThrow({ where: { id: order.id } })).currentWave).toBe(1);

      await db().order.update({ where: { id: order.id }, data: { waveStartedAt: ago(2.1) } });
      await t.app.get(OrdersService).processSecondWave();
      expect((await db().order.findUniqueOrThrow({ where: { id: order.id } })).currentWave).toBe(2);
    });

    it('after the professional cancels, the order starts over: the others can quote again, the one who cancelled cannot', async () => {
      const category = await fx.category();
      const client = await fx.user();
      const pro = await fx.professional(category, 'Escolhido');
      const rival = await fx.professional(category, 'Rival');
      const order = await flow.openOrder(client, category, await fx.address(client));
      const quote = await flow.quote(pro, order.id);
      await flow.quote(rival, order.id, 40_000);
      const booking = await flow.accept(client, quote.id);
      await db().order.update({ where: { id: order.id }, data: { createdAt: ago(5), waveStartedAt: ago(5), currentWave: 2 } });

      expect((await (await t.as(pro)).post(`/bookings/${booking.id}/cancel`).send({ reason: 'Fiquei doente' })).status).toBe(201);
      const reopened = await db().order.findUniqueOrThrow({ where: { id: order.id } });
      expect(reopened).toMatchObject({ status: 'OPEN', currentWave: 1 });
      expect(reopened.waveStartedAt.getTime()).toBeGreaterThan(Date.now() - 60_000);

      // The rival, whose quote was rejected when the other one was accepted, sees the order again and quotes anew.
      expect(await availableTo(rival)).toContain(order.id);
      expect((await (await t.as(rival)).get(`/orders/${order.id}`)).body.myQuote).toBeNull();
      const again = await sendQuote(rival, order.id);
      expect(again.status).toBe(201);
      expect(again.body).toMatchObject({ status: 'SENT', amountCents: 30_000 });
      expect(await db().quote.count({ where: { orderId: order.id, professionalId: rival } })).toBe(1);
      expect(await availableTo(rival)).not.toContain(order.id);
      expect((await (await t.as(rival)).get(`/orders/${order.id}`)).body.myQuote).toMatchObject({ status: 'SENT' });

      // Whoever had the service and cancelled it does not get it back.
      expect(await availableTo(pro)).not.toContain(order.id);
      expect((await sendQuote(pro, order.id)).status).toBe(409);
    });

    it('in the same round, a quote the client rejected still cannot be sent again', async () => {
      const category = await fx.category();
      const client = await fx.user();
      const pro = await fx.professional(category);
      const order = await flow.openOrder(client, category, await fx.address(client));
      const quote = await flow.quote(pro, order.id);
      expect((await (await t.as(client)).post(`/quotes/${quote.id}/reject`)).status).toBe(201);
      expect(await availableTo(pro)).not.toContain(order.id);
      expect((await sendQuote(pro, order.id)).status).toBe(409);
    });
  });
});
