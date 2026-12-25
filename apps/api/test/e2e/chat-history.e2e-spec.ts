import { BusinessRules } from '../../src/config/business-rules';
import { OrdersService } from '../../src/modules/orders/orders.service';
import { RankingService } from '../../src/modules/ranking/ranking.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

/**
 * Every step of an order between a client and a professional stays in their chat: the direct order,
 * quotes sent, rejected or withdrawn, the order that expired or was cancelled, and a cancelled service,
 * with who did it and why.
 */
describe('Chat history of orders', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });

  afterAll(() => t.close());

  const firstName = async (userId: string) => (await t.prisma.user.findUniqueOrThrow({ where: { id: userId } })).name!.split(' ')[0];

  /** The chat between both, oldest first, as the professional reads it. */
  async function chat(clientId: string, proId: string) {
    const conversation = await t.prisma.conversation.findUniqueOrThrow({
      where: { clientId_professionalId: { clientId, professionalId: proId } },
    });
    const res = await (await t.as(proId)).get(`/conversations/${conversation.id}/messages`);
    expect(res.status).toBe(200);
    return res.body as { authorId: string; text: string; event: string | null; orderId: string | null; bookingId: string | null }[];
  }

  async function directOrder(clientId: string, proId: string, categoryId: string, addressId: string) {
    const res = await (await t.as(clientId)).post('/orders').send({
      type: 'DIRECT',
      targetProfessionalId: proId,
      categoryId,
      addressId,
      description: 'Pintar a parede da sala de branco gelo.',
    });
    expect(res.status).toBe(201);
    return res.body as { id: string };
  }

  it('a direct order that expires and is cancelled stays in the chat, with who cancelled and why', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Ana');
    const order = await directOrder(client, pro, category, address);

    // The professional did not answer in time.
    await t.prisma.order.update({ where: { id: order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await t.app.get(OrdersService).processDirectDeadlines();
    expect((await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('EXPIRED');

    const cancel = await (await t.as(client)).post(`/orders/${order.id}/cancel`).send({ reason: 'Resolvi de outro jeito' });
    expect(cancel.status).toBe(201);
    expect(cancel.body).toMatchObject({ status: 'CANCELLED', cancelReason: 'Resolvi de outro jeito' });

    const messages = await chat(client, pro);
    expect(messages.map((m) => [m.event, m.orderId])).toEqual([
      [null, order.id],
      ['ORDER_EXPIRED', order.id],
      ['ORDER_CANCELLED', order.id],
    ]);
    expect(messages[1].text).toBe(`O prazo acabou sem resposta de ${await firstName(pro)}.`);
    expect(messages[2]).toMatchObject({
      authorId: client,
      text: `Pedido cancelado por ${await firstName(client)}. Motivo: Resolvi de outro jeito`,
    });
  });

  it('quotes sent, rejected and withdrawn are kept in each chat', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const first = await fx.professional(category, 'Primeiro');
    const second = await fx.professional(category, 'Segundo');
    const order = await flow.openOrder(client, category, address);
    const rejected = await flow.quote(first, order.id, 20_000);
    const withdrawn = await flow.quote(second, order.id, 30_000);

    expect((await (await t.as(client)).post(`/quotes/${rejected.id}/reject`)).status).toBe(201);
    expect((await (await t.as(second)).post(`/quotes/${withdrawn.id}/withdraw`)).status).toBe(201);

    const withFirst = await chat(client, first);
    expect(withFirst.map((m) => [m.event, m.authorId])).toEqual([
      ['QUOTE_SENT', first],
      ['QUOTE_REJECTED', client],
    ]);
    expect(withFirst[0].text).toMatch(new RegExp(`^${await firstName(first)} enviou um orçamento de R\\$\\s?200`));
    expect(withFirst[1].text).toBe(`${await firstName(client)} recusou o orçamento.`);

    const withSecond = await chat(client, second);
    expect(withSecond.map((m) => [m.event, m.authorId])).toEqual([
      ['QUOTE_SENT', second],
      ['QUOTE_WITHDRAWN', second],
    ]);
  });

  it('cancelling an order with quotes is kept in the chat with each professional who quoted', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Orcou');
    const order = await flow.openOrder(client, category, address);
    await flow.quote(pro, order.id);

    // Without a reason, the note just says who cancelled.
    expect((await (await t.as(client)).post(`/orders/${order.id}/cancel`)).status).toBe(201);
    const last = (await chat(client, pro)).at(-1)!;
    expect(last).toMatchObject({ event: 'ORDER_CANCELLED', authorId: client, text: `Pedido cancelado por ${await firstName(client)}.` });
  });

  it('a booked service cancelled by the professional keeps who cancelled and why', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Cancelou');
    const { booking } = await flow.booking(client, pro, category, address);

    const res = await (await t.as(pro)).post(`/bookings/${booking.id}/cancel`).send({ reason: 'Fiquei doente' });
    expect(res.status).toBe(201);

    const messages = await chat(client, pro);
    expect(messages.map((m) => m.event)).toEqual(['QUOTE_SENT', null, 'BOOKING_CANCELLED']);
    expect(messages[1].bookingId).toBe(booking.id);
    expect(messages[2]).toMatchObject({
      authorId: pro,
      bookingId: booking.id,
      text: `Serviço cancelado por ${await firstName(pro)}. Motivo: Fiquei doente`,
    });
  });

  it('the professional refuses a direct order with a reason: kept in the chat, and the client is free at once', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Recusou');
    const other = await fx.professional(category, 'Outro');
    const order = await directOrder(client, pro, category, address);

    // Only the professional it was sent to can refuse it, and only with a reason.
    expect((await (await t.as(other)).post(`/orders/${order.id}/decline`).send({ reason: 'Não posso' })).status).toBe(404);
    expect((await (await t.as(pro)).post(`/orders/${order.id}/decline`).send({ reason: 'x' })).status).toBe(400);
    expect((await (await t.as(pro)).post(`/orders/${order.id}/decline`).send({})).status).toBe(400);

    const res = await (await t.as(pro)).post(`/orders/${order.id}/decline`).send({ reason: 'Agenda cheia esta semana' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'EXPIRED', declineReason: 'Agenda cheia esta semana' });
    expect((await (await t.as(pro)).post(`/orders/${order.id}/decline`).send({ reason: 'De novo' })).status).toBe(400);

    const messages = await chat(client, pro);
    expect(messages.at(-1)).toMatchObject({
      event: 'ORDER_DECLINED',
      authorId: pro,
      orderId: order.id,
      text: `${await firstName(pro)} recusou o pedido. Motivo: Agenda cheia esta semana`,
    });

    // The client opens it to everyone right away; the professional who refused does not get it back.
    expect((await (await t.as(client)).post(`/orders/${order.id}/open-to-all`)).status).toBe(201);
    const available = await (await t.as(pro)).get('/orders/available');
    expect(available.body.map((o: { id: string }) => o.id)).not.toContain(order.id);
    const quote = await (
      await t.as(pro)
    )
      .post(`/orders/${order.id}/quotes`)
      .send({ amountCents: 20_000, proposedStartDate: new Date(Date.now() + 2 * 86_400_000).toISOString() });
    expect(quote.status).toBe(403);
  });

  it('refusing counts as a fast answer; a missed deadline weighs on the response time, never on the stars', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const refuses = await fx.professional(category, 'Responde');
    const ignores = await fx.professional(category, 'Ignora');

    const declined = await directOrder(client, refuses, category, address);
    expect((await (await t.as(refuses)).post(`/orders/${declined.id}/decline`).send({ reason: 'Não atendo esse bairro' })).status).toBe(
      201,
    );

    const missed = await directOrder(client, ignores, category, address);
    const deadline = new Date(Date.now() - 1000);
    const createdAt = new Date(deadline.getTime() - BusinessRules.DIRECT_ORDER_DEADLINE_MS);
    await t.prisma.order.update({ where: { id: missed.id }, data: { createdAt, expiresAt: deadline } });
    await t.app.get(OrdersService).processDirectDeadlines();
    expect((await t.prisma.order.findUniqueOrThrow({ where: { id: missed.id } })).deadlineMissedAt).not.toBeNull();

    await t.app.get(RankingService).refreshMetrics();
    const metrics = async (id: string) => t.prisma.professionalMetrics.findUniqueOrThrow({ where: { professionalId: id } });
    const fast = await metrics(refuses);
    const slow = await metrics(ignores);
    expect(fast.avgResponseMinutes).toBeLessThan(5);
    expect(slow.avgResponseMinutes).toBe(240);
    // Stars stay where they were for both.
    expect(fast.adjustedRating).toBe(4);
    expect(slow.adjustedRating).toBe(4);
  });

  it('a cancel reason that is too short is refused', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const order = await flow.openOrder(client, category, address);
    expect((await (await t.as(client)).post(`/orders/${order.id}/cancel`).send({ reason: 'x' })).status).toBe(400);
  });
});
