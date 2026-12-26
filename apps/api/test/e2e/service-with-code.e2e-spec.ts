import { startOfBrasiliaDay } from '../../src/integrations/asaas/asaas-dates';
import { BookingsService } from '../../src/modules/bookings/bookings.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms);

/**
 * A service starts with the client's code, typed by the professional on the booked day, and always ends, whoever forgets
 * it. One that does not happen lowers the percentage of who is to blame, and nothing else.
 */
describe('A service: booked, started with the code, completed', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });
  afterEach(() => jest.useRealTimers());
  afterAll(() => t.close());

  interface Service {
    category: string;
    client: string;
    pro: string;
    id: string;
    orderId: string;
  }
  /** A service booked for now. `withPro` gives another one to a professional the test already has. */
  async function booked(withPro?: { pro: string; category: string }): Promise<Service> {
    const category = withPro?.category ?? (await fx.category());
    const client = await fx.user();
    const pro = withPro?.pro ?? (await fx.professional(category));
    const { booking, order } = await flow.booking(client, pro, category, await fx.address(client));
    await flow.arrive(booking.id);
    return { category, client, pro, id: booking.id, orderId: order.id };
  }
  async function underWay(withPro?: { pro: string; category: string }): Promise<Service> {
    const b = await booked(withPro);
    await flow.start(b.pro, b.id);
    return b;
  }

  const post = async (user: string, id: string, action: string, body?: object) =>
    (await t.as(user)).post(`/bookings/${id}/${action}`).send(body);
  const see = async (user: string, id: string) => (await (await t.as(user)).get(`/bookings/${id}`)).body;
  const row = (id: string) => t.prisma.booking.findUniqueOrThrow({ where: { id } });
  const set = (id: string, data: object) => t.prisma.booking.update({ where: { id }, data });
  const codeOf = async (bookingId: string) => (await t.prisma.bookingCode.findUniqueOrThrow({ where: { bookingId } })).code;
  const wrongFor = async (id: string) => ((await codeOf(id)) === '0000' ? '1111' : '0000');
  const orderStatus = async (id: string) => (await t.prisma.order.findUniqueOrThrow({ where: { id } })).status;
  const proStatus = async (userId: string) => (await t.prisma.professionalProfile.findUniqueOrThrow({ where: { userId } })).status;
  const activeJobs = async (pro: string) => (await (await t.as(pro)).get('/users/me')).body.professional.activeJobs;
  const notified = (userId: string, type: string) =>
    t.prisma.notification.count({ where: { userId, data: { path: ['type'], equals: type } } });
  const reminders = async (userId: string) =>
    (await t.prisma.notification.findMany({ where: { userId, data: { path: ['type'], equals: 'booking.reminder' } } })).map((n) => n.title);
  const bookings = () => t.app.get(BookingsService);
  /** Only the date is fake: the database and the requests keep real timers. */
  const at = (date: Date) =>
    jest.useFakeTimers({
      now: date,
      doNotFake: [
        'nextTick',
        'setImmediate',
        'setInterval',
        'setTimeout',
        'clearImmediate',
        'clearInterval',
        'clearTimeout',
        'queueMicrotask',
        'performance',
        'hrtime',
      ],
    });

  describe('starting', () => {
    it('the client sees 4 digits, and only they put the service under way, for both', async () => {
      const b = await booked();
      const { startCode } = await see(b.client, b.id);
      expect(startCode).toMatch(/^\d{4}$/);
      expect((await see(b.pro, b.id)).startCode).toBeNull();
      for (const [user, action] of [
        [b.pro, 'done'],
        [b.client, 'confirm'],
      ])
        expect((await post(user, b.id, action)).status).toBe(400);

      expect((await post(b.client, b.id, 'start', { code: startCode })).status).toBe(403);
      expect((await post(b.pro, b.id, 'start', { code: await wrongFor(b.id) })).status).toBe(400);
      expect((await post(b.pro, b.id, 'start', { code: '12' })).status).toBe(400);
      expect((await row(b.id)).startedAt).toBeNull();

      const started = await post(b.pro, b.id, 'start', { code: startCode });
      expect(started.body).toMatchObject({ status: 'SCHEDULED', startedAt: expect.any(String) });
      expect(await notified(b.client, 'booking.started')).toBe(1);
      expect(await see(b.client, b.id)).toMatchObject({ startCode: null, startedAt: started.body.startedAt });
      // A second tap changes nothing.
      expect((await post(b.pro, b.id, 'start', { code: startCode })).body.startedAt).toBe(started.body.startedAt);
    });

    it('works from the first to the last minute of the booked day, and on no other', async () => {
      const b = await booked();
      const code = await codeOf(b.id);
      const today = startOfBrasiliaDay(new Date()).getTime();
      await set(b.id, { scheduledStart: new Date(today + DAY + HOUR) });
      expect((await post(b.pro, b.id, 'start', { code })).status).toBe(400);
      await set(b.id, { scheduledStart: new Date(today - 1000) });
      expect((await post(b.pro, b.id, 'start', { code })).status).toBe(400);
      await set(b.id, { scheduledStart: new Date(today) });
      expect((await post(b.pro, b.id, 'start', { code })).status).toBe(201);
    });

    it('after 5 wrong codes even the right one waits 15 minutes', async () => {
      const b = await booked();
      const [code, wrong] = [await codeOf(b.id), await wrongFor(b.id)];
      const statuses: number[] = [];
      for (let i = 0; i < 5; i++) statuses.push((await post(b.pro, b.id, 'start', { code: wrong })).status);
      expect(statuses).toEqual([400, 400, 400, 400, 429]);
      expect((await post(b.pro, b.id, 'start', { code })).status).toBe(429);
      const { lockedUntil } = await t.prisma.bookingCode.findUniqueOrThrow({ where: { bookingId: b.id } });
      expect(lockedUntil!.getTime()).toBeGreaterThan(Date.now() + 14 * MINUTE);
      await t.prisma.bookingCode.update({ where: { bookingId: b.id }, data: { lockedUntil: ago(1000) } });
      expect((await post(b.pro, b.id, 'start', { code })).status).toBe(201);
    });
  });

  describe('a booked day that ends without the code', () => {
    it('the service did not happen: it weighs on the professional, frees the slot, and the client can reopen the order', async () => {
      const b = await booked();
      const today = await booked(b);
      await set(b.id, { scheduledStart: new Date(startOfBrasiliaDay(new Date()).getTime() - 1000) });
      for (let i = 0; i < 2; i++) await bookings().processNotStarted();
      expect(await row(b.id)).toMatchObject({ status: 'NO_SHOW', blamedId: b.pro });
      expect((await row(today.id)).status).toBe('SCHEDULED');
      expect(await orderStatus(b.orderId)).toBe('EXPIRED');
      expect(await activeJobs(b.pro)).toBe(1);
      for (const user of [b.client, b.pro]) {
        expect(await notified(user, 'booking.not_started')).toBe(1);
        expect((await post(user, b.id, 'reviews', { stars: 1 })).status).toBe(400);
        expect((await post(user, b.id, 'cancel', { reason: 'Desisti' })).status).toBe(409);
      }
      expect((await (await t.as(b.client)).post(`/orders/${b.orderId}/reopen`)).body.status).toBe('OPEN');
    });

    it('one already under way goes on, however many days it takes', async () => {
      const b = await underWay();
      await set(b.id, { scheduledStart: ago(5 * DAY), startedAt: ago(5 * DAY) });
      await bookings().processNotStarted();
      expect((await row(b.id)).status).toBe('SCHEDULED');
    });

    it('both are told when to use the code: at the booked time, when it is late, and a last call', async () => {
      const b = await booked();
      const day = startOfBrasiliaDay(new Date()).getTime();
      const run = async (hour: number, scheduledHour: number) => {
        await set(b.id, { scheduledStart: new Date(day + scheduledHour * HOUR) });
        at(new Date(day + hour * HOUR));
        for (let i = 0; i < 2; i++) await bookings().processDayReminders();
        jest.useRealTimers();
        const all = [await reminders(b.client), await reminders(b.pro)];
        await t.prisma.notification.deleteMany({ where: { userId: { in: [b.client, b.pro] } } });
        return all;
      };
      expect(await run(12.9, 13)).toEqual([[], []]);
      expect(await run(13, 13)).toEqual([['Está na hora do serviço'], ['Está na hora do serviço']]);
      expect(await run(13.5, 13)).toEqual([['O profissional chegou?'], []]);
      expect(await run(20, 13)).toEqual([['Falta o código do serviço'], ['Falta o código do serviço']]);
      // Booked for the evening: the last call is an hour after it.
      expect(await run(20, 20)).toEqual([['Está na hora do serviço'], ['Está na hora do serviço']]);
      expect(await run(22, 21)).toEqual([['Falta o código do serviço'], ['Falta o código do serviço']]);
      await set(b.id, { startedAt: new Date() });
      expect(await run(20, 13)).toEqual([[], []]);
    });
  });

  describe('finishing', () => {
    it('the client finishes it alone: completed at once, and the professional is told and has nothing to do', async () => {
      const b = await underWay();
      expect((await post(b.client, b.id, 'confirm')).body.status).toBe('COMPLETED');
      expect(await orderStatus(b.orderId)).toBe('COMPLETED');
      expect(await notified(b.pro, 'review.available')).toBe(1);
      expect((await post(b.pro, b.id, 'done')).status).toBe(409);
      expect((await post(b.pro, b.id, 'reviews', { stars: 5 })).status).toBe(201);
    });

    it('the slot is free as soon as the professional finishes, nobody cancels then, and the client can disagree every time', async () => {
      const b = await underWay();
      expect((await post(b.client, b.id, 'not-done')).status).toBe(409);
      expect(await activeJobs(b.pro)).toBe(1);
      for (let i = 1; i <= 2; i++) {
        expect((await post(b.pro, b.id, 'done')).status).toBe(201);
        expect(await activeJobs(b.pro)).toBe(0);
        for (const user of [b.client, b.pro]) expect((await post(user, b.id, 'cancel', { reason: 'Não quero mais' })).status).toBe(409);
        expect((await post(b.client, b.id, 'not-done')).body).toMatchObject({ status: 'SCHEDULED', completedByProAt: null });
        expect(await activeJobs(b.pro)).toBe(0);
        expect(await notified(b.pro, 'booking.not_done')).toBe(i);
      }
      // Under way again: it can be cancelled.
      expect((await post(b.client, b.id, 'cancel', { reason: 'Não quero mais' })).body.blamedId).toBe(b.client);
    });

    it('a busy professional is available again when they finish one', async () => {
      const first = await booked();
      const second = await underWay(first);
      await booked(first);
      expect(await proStatus(first.pro)).toBe('BUSY');
      await post(first.pro, second.id, 'done');
      expect(await proStatus(first.pro)).toBe('AVAILABLE');
    });

    it('the lists give the app what it needs to keep each order in one place: booked, under way, over', async () => {
      const b = await booked();
      const order = async () => (await (await t.as(b.client)).get('/orders')).body[0];
      const service = async () => (await (await t.as(b.client)).get('/bookings?as=client')).body[0];
      expect(await order()).toMatchObject({ status: 'CLOSED' });
      expect(await service()).toMatchObject({ id: b.id, orderId: b.orderId, status: 'SCHEDULED', startedAt: null });
      await flow.start(b.pro, b.id);
      expect(await service()).toMatchObject({ status: 'SCHEDULED', startedAt: expect.any(String) });
      await post(b.client, b.id, 'confirm');
      expect(await order()).toMatchObject({ status: 'COMPLETED' });
      expect(await service()).toMatchObject({ status: 'COMPLETED', completedAt: (await row(b.id)).completedAt!.toISOString() });
    });

    it('closes by itself 3 days after the professional finished, or 30 days after it started when nobody did', async () => {
      const cases = [
        ['COMPLETED', { completedByProAt: ago(3 * DAY + HOUR) }],
        ['SCHEDULED', { startedAt: ago(31 * DAY), completedByProAt: ago(2 * DAY) }],
        ['COMPLETED', { startedAt: ago(30 * DAY + HOUR) }],
        ['SCHEDULED', { startedAt: ago(29 * DAY) }],
        // The client said it was not finished: the 30 days count from there, and then it ends too.
        ['SCHEDULED', { startedAt: ago(40 * DAY), notDoneAt: ago(2 * DAY) }],
        ['COMPLETED', { startedAt: ago(40 * DAY), notDoneAt: ago(30 * DAY + HOUR) }],
      ] as const;
      const services: string[] = [];
      for (const [, data] of cases) {
        const { id } = await underWay();
        await set(id, data);
        services.push(id);
      }
      await bookings().processAutoComplete();
      for (const [i, [status]] of cases.entries()) expect([i, (await row(services[i])).status]).toEqual([i, status]);
      expect(await row(services[0])).toMatchObject({ confirmedByClientAt: null, completedAt: expect.any(Date) });
    });

    it('both are reminded once a week while nobody finishes it', async () => {
      const [recent, long, finished] = [await underWay(), await underWay(), await underWay()];
      await set(recent.id, { startedAt: ago(6 * DAY) });
      await set(long.id, { startedAt: ago(15 * DAY) });
      await set(finished.id, { startedAt: ago(8 * DAY), completedByProAt: ago(DAY) });
      for (let i = 0; i < 2; i++) await bookings().processReminders();
      for (const user of [long.client, long.pro]) expect(await reminders(user)).toEqual(['O serviço já terminou?']);
      for (const b of [recent, finished]) expect(await reminders(b.client)).toEqual([]);
      await t.prisma.notification.updateMany({ where: { userId: long.client }, data: { createdAt: ago(7 * DAY + HOUR) } });
      await t.prisma.notification.updateMany({ where: { userId: long.pro }, data: { createdAt: ago(7 * DAY + HOUR) } });
      await bookings().processReminders();
      expect(await reminders(long.pro)).toHaveLength(2);
    });
  });

  describe('cancelling, and the percentage of kept services', () => {
    it('weighs on who cancelled, except on a client whose professional is 30 minutes late', async () => {
      const blamed = async (b: Service, by: string, data: object) => {
        await set(b.id, data);
        const res = await post(by, b.id, 'cancel', { reason: 'Tive um imprevisto' });
        expect(res.status).toBe(201);
        expect(await orderStatus(b.orderId)).toBe('CANCELLED');
        return res.body.blamedId === b.client ? 'client' : res.body.blamedId === b.pro ? 'pro' : null;
      };
      const [soon, late] = [{ scheduledStart: ago(29 * MINUTE) }, { scheduledStart: ago(31 * MINUTE) }];
      let b = await booked();
      expect(await blamed(b, b.client, { scheduledStart: new Date(Date.now() + DAY) })).toBe('client');
      b = await booked();
      expect(await blamed(b, b.client, soon)).toBe('client');
      b = await booked();
      expect(await blamed(b, b.client, late)).toBe('pro');
      b = await booked();
      expect(await blamed(b, b.pro, late)).toBe('pro');
      b = await underWay();
      expect(await blamed(b, b.client, late)).toBe('client');
      b = await underWay();
      expect(await blamed(b, b.pro, late)).toBe('pro');
    });

    it('shows from 5 services on, for both sides, and counts only what each one is to blame for', async () => {
      const category = await fx.category();
      const client = await fx.user();
      const pro = await fx.professional(category);
      const viewer = await fx.professional(category);
      const address = await fx.address(client);
      const serve = async (end: 'complete' | 'client' | 'pro') => {
        const { booking } = await flow.booking(client, pro, category, address);
        if (end === 'complete') return flow.complete(client, pro, booking.id);
        expect((await post(end === 'client' ? client : pro, booking.id, 'cancel', { reason: 'Imprevisto' })).status).toBe(201);
      };
      const shown = async () => {
        const order = await flow.openOrder(client, category, address);
        await flow.quote(pro, order.id);
        const asViewer = await t.as(viewer);
        const available = (await asViewer.get('/orders/available')).body.find((o: { id: string }) => o.id === order.id);
        const [quote] = (await (await t.as(client)).get(`/orders/${order.id}/quotes`)).body;
        const all = {
          pro: [
            quote.professional.keptPercent,
            (await asViewer.get(`/professionals/${pro}`)).body.keptPercent,
            (await (await t.as(pro)).get('/professionals/me')).body.keptPercent,
          ],
          client: [
            available.clientKeptPercent,
            (await asViewer.get(`/orders/${order.id}`)).body.clientKeptPercent,
            (await asViewer.get(`/users/${client}/profile`)).body.clientKeptPercent,
          ],
        };
        expect(available).not.toHaveProperty('broken');
        await (await t.as(client)).post(`/orders/${order.id}/cancel`);
        return all;
      };

      for (const end of ['complete', 'complete', 'complete', 'pro'] as const) await serve(end);
      expect(await shown()).toEqual({ pro: [null, null, null], client: [null, null, null] });
      // Cancelled by the client: nothing changes for the professional, who still has 4.
      await serve('client');
      await serve('client');
      expect(await shown()).toEqual({ pro: [null, null, null], client: [60, 60, 60] });
      await serve('complete');
      expect(await shown()).toEqual({ pro: [80, 80, 80], client: [66, 66, 66] });
    });
  });
});
