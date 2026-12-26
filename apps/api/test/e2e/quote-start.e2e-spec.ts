import { BusinessRules } from '../../src/config/business-rules';
import { OrdersService } from '../../src/modules/orders/orders.service';
import { RankingService } from '../../src/modules/ranking/ranking.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

/** The professional offers up to 5 days and hours in a quote and the client picks one; one that is gone cannot be booked. */
describe('Days and hours of a quote', () => {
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
    const quote = async (id: string, ...starts: Date[]) =>
      (await t.as(pro)).post(`/orders/${id}/quotes`).send({ amountCents: 15000, starts: starts.map((s) => s.toISOString()) });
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

  /** As if the first day and hour of the quote had gone by. */
  const passStart = async (quoteId: string) => {
    const { start } = await t.prisma.quoteStart.findFirstOrThrow({ where: { quoteId }, orderBy: { start: 'asc' } });
    await t.prisma.quoteStart.update({ where: { quoteId_start: { quoteId, start } }, data: { start: new Date(Date.now() - 1000) } });
  };
  const iso = (dates: Date[]) => dates.map((d) => d.toISOString());

  it('offers from 1 to 5, none twice and none that passed', async () => {
    const { create, quote } = await setup();
    const { id } = (await create()).body;
    const six = [1, 2, 3, 4, 5, 6].map(inHours);
    expect((await quote(id)).status).toBe(400);
    expect((await quote(id, ...six)).status).toBe(400);
    expect((await quote(id, six[0], six[1], six[0])).status).toBe(400);
    expect((await quote(id, six[0], inHours(-1))).status).toBe(400);
    expect((await quote(id, ...six.slice(1))).status).toBe(201);
  });

  it('every one is within the days the client gave', async () => {
    const { create, quote } = await setup();
    const { id } = (await create({ startWithinDays: 3 })).body;
    expect((await quote(id, inHours(24), inHours(24 * 5))).status).toBe(400);
    expect((await quote(id, inHours(24), inHours(48))).status).toBe(201);
  });

  it('the client sees them in order and the one picked is booked', async () => {
    const { client, pro, as, create, quote } = await setup();
    const { id } = (await create()).body;
    const [first, second, third] = [24, 30, 50].map(inHours);
    const quoteId = (await quote(id, third, first, second)).body.id as string;
    const shown = async () => (await as.get(`/orders/${id}/quotes`)).body[0].starts;
    expect(await shown()).toEqual(iso([first, second, third]));

    expect((await as.post(`/quotes/${quoteId}/accept`)).status).toBe(400);
    const notOffered = await flow.tryAccept(client, quoteId, inHours(26));
    expect(notOffered.status).toBe(400);
    expect(notOffered.body.message).toContain('um dos horários');

    expect(await flow.accept(client, quoteId, second)).toMatchObject({ scheduledStart: second.toISOString() });
    expect(await shown()).toEqual(iso([second]));
    expect((await (await t.as(pro)).get('/quotes/mine')).body[0].starts).toEqual(iso([second]));
  });

  it('one that passed leaves, and the quote lasts while another is ahead', async () => {
    const { client, pro, as, create, quote } = await setup();
    const { id } = (await create()).body;
    const later = inHours(10);
    const quoteId = (await quote(id, inHours(1), later)).body.id as string;
    await passStart(quoteId);
    await orders().processPassedStarts();
    expect((await as.get(`/orders/${id}/quotes`)).body[0]).toMatchObject({ status: 'SENT', starts: iso([later]) });
    expect(await notified(pro, 'quote.start_passed')).toHaveLength(0);
    expect((await flow.tryAccept(client, quoteId)).body.message).toContain('já passou');
    expect((await flow.accept(client, quoteId, later)).status).toBe('SCHEDULED');
  });

  it('an hour booked with one client leaves the quotes for the others, and comes back if that service is cancelled', async () => {
    const { client, pro, create, quote } = await setup();
    const other = await setup();
    // The same professional, for a client of another category.
    await t.prisma.professionalCategory.create({ data: { professionalId: pro, categoryId: other.category } });
    const [hour, next, day] = [24, 25, 48].map(inHours);
    const orderA = (await create()).body.id as string;
    const orderB = (await other.create()).body.id as string;
    const orderC = (await create()).body.id as string;
    const a = (await quote(orderA, hour, day)).body.id as string;
    const b = (await quote(orderB, hour, next)).body.id as string;
    const c = (await quote(orderC, hour)).body.id as string;
    const startsOfB = async () => (await other.as.get(`/orders/${orderB}/quotes`)).body[0].starts;

    const booking = await flow.accept(client, a, hour);
    expect(await startsOfB()).toEqual(iso([next]));
    const taken = await flow.tryAccept(other.client, b, hour);
    expect(taken.status).toBe(409);
    expect(taken.body.message).toContain('acabou de agendar');

    // The one that only had that hour ran out: the professional is told and sends others, but not that one.
    await orders().processPassedStarts();
    expect((await t.prisma.quote.findUniqueOrThrow({ where: { id: c } })).status).toBe('EXPIRED');
    expect((await t.prisma.quote.findUniqueOrThrow({ where: { id: b } })).status).toBe('SENT');
    expect(await notified(pro, 'quote.start_passed')).toHaveLength(1);
    const again = await quote(orderC, hour, day);
    expect(again.status).toBe(409);
    expect(again.body.message).toContain('Você já tem um serviço agendado para');
    expect((await quote(orderC, next, day)).status).toBe(201);

    expect((await (await t.as(client)).post(`/bookings/${booking.id}/cancel`).send({ reason: 'Mudei de ideia' })).status).toBe(201);
    expect(await startsOfB()).toEqual(iso([hour, next]));
    expect((await flow.accept(other.client, b, hour)).status).toBe('SCHEDULED');
  });

  it('two clients who pick the same hour at once: only one gets it', async () => {
    const { client, pro, create, quote } = await setup();
    const hour = inHours(24);
    const quotes: string[] = [];
    for (let i = 0; i < 2; i++) quotes.push((await quote((await create()).body.id, hour)).body.id);
    const answers = await Promise.all(quotes.map((id) => flow.tryAccept(client, id, hour)));
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409]);
    expect(await t.prisma.booking.count({ where: { professionalId: pro } })).toBe(1);
  });

  it('with none left it cannot be accepted, before and after the minute job, and the professional sends others', async () => {
    const { client, pro, create, quote } = await setup();
    const { id } = (await create()).body;
    const first = (await quote(id, inHours(1))).body;
    await passStart(first.id);
    for (const step of [() => Promise.resolve(), () => orders().processPassedStarts()]) {
      await step();
      const refused = await flow.tryAccept(client, first.id);
      expect(refused.status).toBe(400);
      expect(refused.body.message).toMatch(/já passou|não estão mais livres/);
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
