import { BusinessRules } from '../../src/config/business-rules';
import { OrdersService } from '../../src/modules/orders/orders.service';
import { RankingService } from '../../src/modules/ranking/ranking.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

/** An order has no date of its own: the professional proposes when to start, and a time that passed cannot be booked. */
describe('Proposed start of a quote', () => {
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

  it('an order takes any start, and asks for no date', async () => {
    const { create, quote } = await setup();
    const { id } = (await create()).body;
    expect((await quote(id, inHours(24 * 20))).status).toBe(201);
  });

  it('a direct order has 4 h to be answered, and missing them counts as the slowest answer', async () => {
    const { pro, create } = await setup();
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

    const order = (await create({ type: 'DIRECT', targetProfessionalId: pro })).body;
    expect(minutesLeft(order)).toBe(240);
    await missDeadline(order);
    expect(await orderOf(order.id)).toMatchObject({ status: 'EXPIRED', deadlineMissedAt: expect.any(Date) });
    expect(await response(pro)).toBe(BusinessRules.MISSED_DIRECT_DEADLINE_MINUTES);
  });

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
