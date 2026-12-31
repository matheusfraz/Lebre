import { BookingsService } from '../../src/modules/bookings/bookings.service';
import { BusinessRules } from '../../src/config/business-rules';
import { NotificationsService } from '../../src/modules/notifications/notifications.service';
import { OrdersService } from '../../src/modules/orders/orders.service';
import { SchedulerService } from '../../src/modules/jobs/scheduler.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

/** The minute job against what people do at the same moment, and orders that must never be left waiting forever. */
describe('Scheduled steps', () => {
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

  const orders = () => t.app.get(OrdersService);
  const orderOf = (id: string) => t.prisma.order.findUniqueOrThrow({ where: { id } });
  const makeDue = (id: string) => t.prisma.order.update({ where: { id }, data: { nextStageAt: new Date(Date.now() - 1000) } });

  async function openOrder() {
    const category = await fx.category();
    const client = await fx.user();
    const pro = await fx.professional(category);
    const order = await flow.openOrder(client, category, await fx.address(client));
    return { category, client, pro, order };
  }

  it('an order whose only quote was rejected goes on through the stages and expires', async () => {
    const { client, pro, order } = await openOrder();
    await (await t.as(client)).post(`/quotes/${(await flow.quote(pro, order.id)).id}/reject`);
    const reopened = await orderOf(order.id);
    expect(reopened.status).toBe('OPEN');
    expect(reopened.nextStageAt!.getTime()).toBeGreaterThan(Date.now() + BusinessRules.NO_QUOTE_STAGE_DELAYS_MS[0] - 60_000);

    for (const stage of [1, 2, 3]) {
      await makeDue(order.id);
      await orders().processNoQuoteStages();
      expect((await orderOf(order.id)).noQuoteStage).toBe(stage);
    }
    expect((await orderOf(order.id)).status).toBe('EXPIRED');
  });

  it('an order left without a next stage by the old rule gets one', async () => {
    const { client, pro, order } = await openOrder();
    await (await t.as(client)).post(`/quotes/${(await flow.quote(pro, order.id)).id}/reject`);
    await t.prisma.order.update({ where: { id: order.id }, data: { nextStageAt: null } });
    await orders().processNoQuoteStages();
    expect(await orderOf(order.id)).toMatchObject({ status: 'OPEN', noQuoteStage: 0, nextStageAt: expect.any(Date) });
  });

  it('an order reopened after a service that did not start goes on through the stages', async () => {
    const { client, pro, order } = await openOrder();
    const booking = await flow.accept(client, (await flow.quote(pro, order.id)).id);
    await t.prisma.booking.update({ where: { id: booking.id }, data: { scheduledStart: new Date(Date.now() - 24 * 3600_000) } });
    await t.app.get(BookingsService).processNotStarted();
    expect((await (await t.as(client)).post(`/orders/${order.id}/reopen`)).status).toBe(201);
    await makeDue(order.id);
    await orders().processNoQuoteStages();
    expect((await orderOf(order.id)).noQuoteStage).toBe(1);
  });

  /** Runs `meanwhile` between the search for due orders and the step, as when someone acts at that very moment. */
  function between(meanwhile: () => Promise<unknown>) {
    const find = t.prisma.order.findMany.bind(t.prisma.order);
    jest.spyOn(t.prisma.order, 'findMany').mockImplementationOnce((async (args: Parameters<typeof find>[0]) => {
      const due = await find(args);
      await meanwhile();
      return due;
    }) as never);
  }

  it('a quote sent at the moment of a stage is not lost', async () => {
    const { pro, order } = await openOrder();
    await t.prisma.order.update({ where: { id: order.id }, data: { noQuoteStage: 2 } });
    await makeDue(order.id);
    between(() => flow.quote(pro, order.id));
    await orders().processNoQuoteStages();
    expect((await orderOf(order.id)).status).toBe('NEGOTIATING');
  });

  it('a direct order answered or cancelled at the deadline is not expired', async () => {
    const category = await fx.category();
    const direct = async (client: string, pro: string) => {
      const res = await (await t.as(client)).post('/orders').send({
        type: 'DIRECT',
        targetProfessionalId: pro,
        categoryId: category,
        addressId: await fx.address(client),
        description: 'Trocar o chuveiro do banheiro.',
      });
      expect(res.status).toBe(201);
      await t.prisma.order.update({ where: { id: res.body.id }, data: { expiresAt: new Date(Date.now() + 1500) } });
      return res.body.id as string;
    };
    const [a, b, pro] = [await fx.user(), await fx.user(), await fx.professional(category)];
    const answered = await direct(a, pro);
    const cancelled = await direct(b, pro);
    await t.prisma.order.updateMany({ where: { id: { in: [answered, cancelled] } }, data: { expiresAt: new Date(Date.now() - 1000) } });
    between(async () => {
      await flow.quote(pro, answered);
      expect((await (await t.as(b)).post(`/orders/${cancelled}/cancel`).send({})).status).toBe(201);
    });
    await orders().processDirectDeadlines();
    expect((await orderOf(answered)).status).toBe('NEGOTIATING');
    expect((await orderOf(cancelled)).status).toBe('CANCELLED');
  });

  it('two direct orders sent at once to the same professional: only one goes through', async () => {
    const category = await fx.category();
    const [client, pro] = [await fx.user(), await fx.professional(category)];
    const body = {
      type: 'DIRECT',
      targetProfessionalId: pro,
      categoryId: category,
      addressId: await fx.address(client),
      description: 'Trocar o chuveiro do banheiro.',
    };
    const as = await t.as(client);
    const sent = await Promise.all([1, 2, 3].map(() => as.post('/orders').send(body)));
    expect(sent.map((r) => r.status).sort()).toEqual([201, 409, 409]);
  });

  it('a step that fails does not stop the next ones, nor one order the others', async () => {
    const [first, second] = [await openOrder(), await openOrder()];
    await makeDue(first.order.id);
    await makeDue(second.order.id);
    const release = t.app.get(OrdersService)['ranking'];
    const original = release.releaseSecondWave.bind(release);
    jest.spyOn(release, 'releaseSecondWave').mockImplementation((id, tx) => {
      if (id === first.order.id) throw new Error('broken order');
      return original(id, tx);
    });
    jest.spyOn(orders(), 'processDirectDeadlines').mockRejectedValue(new Error('broken step'));
    const queue = jest.spyOn(t.app.get(NotificationsService), 'processQueue');
    // The app under test has no scheduled jobs, so the cycle is built here with the real steps.
    const webhook = { processPending: jest.fn().mockResolvedValue(0) };
    const none = undefined as never;
    const queueOwner = t.app.get(NotificationsService);
    await new SchedulerService(
      t.prisma,
      orders(),
      t.app.get(BookingsService),
      none,
      none,
      none,
      none,
      webhook as never,
      webhook as never,
      queueOwner,
      none,
    ).everyMinute();
    expect(webhook.processPending).toHaveBeenCalled();
    expect((await orderOf(first.order.id)).noQuoteStage).toBe(0);
    expect((await orderOf(second.order.id)).noQuoteStage).toBe(1);
    expect(queue).toHaveBeenCalled();
  });

  it('a cancelled service no longer shows the street or the phones', async () => {
    const { client, pro, order } = await openOrder();
    const booking = await flow.accept(client, (await flow.quote(pro, order.id)).id);
    expect((await (await t.as(client)).post(`/bookings/${booking.id}/cancel`).send({ reason: 'Mudei de ideia' })).status).toBe(201);

    const seenByPro = (await (await t.as(pro)).get(`/bookings/${booking.id}`)).body;
    expect(seenByPro.order.address).toEqual({ neighborhood: 'Centro', city: 'Leopoldina' });
    expect(seenByPro.client.phone).toBeNull();
    const seenByClient = (await (await t.as(client)).get(`/bookings/${booking.id}`)).body;
    expect(seenByClient.order.address.text).toBe('Rua das Flores, 120');
    expect(seenByClient.professional.user.phone).toBeNull();
  });
});
