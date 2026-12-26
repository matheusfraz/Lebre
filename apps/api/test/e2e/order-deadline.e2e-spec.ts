import { OrdersService } from '../../src/modules/orders/orders.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow, inDays } from '../support/fixtures';

/** The client says until when they want the service, and each quote proposes one day and hour within it. */
describe('Deadline of an order', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });
  afterAll(() => t.close());

  const orders = () => t.app.get(OrdersService);
  const orderOf = (id: string) => t.prisma.order.findUniqueOrThrow({ where: { id } });
  const notified = (userId: string, type: string) =>
    t.prisma.notification.count({ where: { userId, data: { path: ['type'], equals: type } } });
  /** The end of the day in Brasília, `days` from today. */
  const lastMoment = (days: number) => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(inDays(days));
    return new Date(`${day}T23:59:59-03:00`);
  };

  async function setup() {
    const category = await fx.category();
    const client = await fx.user();
    const pro = await fx.professional(category);
    const addressId = await fx.address(client);
    const as = await t.as(client);
    const create = (extra: object = {}) =>
      as.post('/orders').send({ type: 'OPEN', categoryId: category, addressId, description: 'Cortar a grama do quintal.', ...extra });
    const quote = async (id: string, start: Date, by = pro) =>
      (await t.as(by)).post(`/orders/${id}/quotes`).send({ amountCents: 15000, proposedStartDate: start.toISOString() });
    /** As if every day the client gave had gone by. */
    const passDeadline = (id: string) => t.prisma.order.update({ where: { id }, data: { startBy: new Date(Date.now() - 1000) } });
    return { category, client, pro, as, create, quote, passDeadline };
  }

  it('is the end of the last day, for 3, 7 or 30 days, and no other number', async () => {
    const { create } = await setup();
    for (const days of [3, 7, 30]) {
      const { body } = await create({ startWithinDays: days });
      expect(body).toMatchObject({ startWithinDays: days, startBy: lastMoment(days).toISOString() });
    }
    expect((await create({ startWithinDays: 5 })).status).toBe(400);
  });

  it('as soon as possible has no last day', async () => {
    const { create, quote } = await setup();
    const { body } = await create();
    expect(body).toMatchObject({ startWithinDays: null, startBy: null });
    expect((await quote(body.id, inDays(60))).status).toBe(201);
  });

  it('is shown to the professional, who can only propose a start within it, and choosing the quote books it', async () => {
    const { client, pro, create, quote } = await setup();
    const { id, startBy } = (await create({ startWithinDays: 3 })).body;
    const asPro = await t.as(pro);
    const listed = (await asPro.get('/orders/available')).body.find((o: { id: string }) => o.id === id);
    expect(new Date(listed.start_by).toISOString()).toBe(startBy);
    expect((await asPro.get(`/orders/${id}`)).body.startBy).toBe(startBy);

    const late = await quote(id, new Date(lastMoment(3).getTime() + 60_000));
    expect(late.status).toBe(400);
    expect(late.body.message).toContain('Escolha um dia dentro do prazo');

    const lastHour = new Date(lastMoment(3).getTime() - 3600_000);
    const sent = await quote(id, lastHour);
    expect(sent.status).toBe(201);
    expect(await flow.accept(client, sent.body.id)).toMatchObject({ status: 'SCHEDULED', scheduledStart: lastHour.toISOString() });
  });

  it('expires the order when it ends with nobody chosen, and renewing counts the days again', async () => {
    const { client, pro, as, create, quote, passDeadline } = await setup();
    const { id } = (await create({ startWithinDays: 7 })).body;
    const quoteId = (await quote(id, inDays(1))).body.id as string;
    await orders().processPassedDeadlines();
    expect((await orderOf(id)).status).toBe('NEGOTIATING');

    await passDeadline(id);
    await orders().processPassedDeadlines();
    await orders().processPassedDeadlines();
    expect(await orderOf(id)).toMatchObject({ status: 'EXPIRED', nextStageAt: null });
    expect((await t.prisma.quote.findUniqueOrThrow({ where: { id: quoteId } })).status).toBe('EXPIRED');
    expect((await as.post(`/quotes/${quoteId}/accept`)).status).toBe(400);
    expect(await notified(client, 'order.deadline_passed')).toBe(1);
    // Nothing to send again: the order is over for the professional.
    expect(await notified(pro, 'quote.start_passed')).toBe(0);

    expect((await as.post(`/orders/${id}/reopen`)).status).toBe(201);
    expect(await orderOf(id)).toMatchObject({ status: 'OPEN', startBy: lastMoment(7) });
    expect((await quote(id, inDays(6))).status).toBe(201);
  });

  it('a direct order that ran out of days does not count as unanswered, and can be opened to everyone', async () => {
    const { pro, as, create, quote, passDeadline } = await setup();
    const { id } = (await create({ type: 'DIRECT', targetProfessionalId: pro, startWithinDays: 3 })).body;
    await quote(id, inDays(1));
    await passDeadline(id);
    await orders().processPassedDeadlines();
    expect(await orderOf(id)).toMatchObject({ status: 'EXPIRED', deadlineMissedAt: null });
    expect((await as.post(`/orders/${id}/reopen`)).status).toBe(201);
    expect(await orderOf(id)).toMatchObject({ type: 'OPEN', status: 'OPEN', startBy: lastMoment(3) });
  });

  it('counts the days again when it is reopened after the professional cancelled', async () => {
    const { client, pro, create, quote } = await setup();
    const { id } = (await create({ startWithinDays: 3 })).body;
    const booking = await flow.accept(client, (await quote(id, inDays(1))).body.id);
    await t.prisma.order.update({ where: { id }, data: { startBy: inDays(-1) } });
    expect((await (await t.as(pro)).post(`/bookings/${booking.id}/cancel`).send({ reason: 'Tive um imprevisto' })).status).toBe(201);
    expect((await (await t.as(client)).post(`/orders/${id}/reopen`)).status).toBe(201);
    expect(await orderOf(id)).toMatchObject({ status: 'OPEN', startBy: lastMoment(3) });
  });
});
