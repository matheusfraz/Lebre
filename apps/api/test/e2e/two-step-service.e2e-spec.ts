import { BookingsService } from '../../src/modules/bookings/bookings.service';
import { NoShowsService } from '../../src/modules/bookings/no-shows.service';
import { ADMIN_CLAIMS, createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

/** A service has two steps, booked and completed, and always ends, whoever forgets it or disagrees. */
describe('A service: booked, then completed', () => {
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
  const DAY = 24 * HOUR;
  const ago = (ms: number) => new Date(Date.now() - ms);

  /** A service booked for an hour ago. `withPro` gives another one to a professional the test already has. */
  async function booked(withPro?: { pro: string; category: string }) {
    const category = withPro?.category ?? (await fx.category());
    const client = await fx.user();
    const pro = withPro?.pro ?? (await fx.professional(category));
    const { booking, order } = await flow.booking(client, pro, category, await fx.address(client));
    await flow.arrive(booking.id);
    return { category, client, pro, id: booking.id, orderId: order.id };
  }

  const post = async (user: string, id: string, action: string, body?: object) =>
    (await t.as(user)).post(`/bookings/${id}/${action}`).send(body);
  const row = (id: string) => t.prisma.booking.findUniqueOrThrow({ where: { id } });
  const set = (id: string, data: object) => t.prisma.booking.update({ where: { id }, data });
  const orderStatus = async (id: string) => (await t.prisma.order.findUniqueOrThrow({ where: { id } })).status;
  const noShowOf = (bookingId: string) => t.prisma.incident.findFirstOrThrow({ where: { bookingId, type: 'NO_SHOW' } });
  const profile = (userId: string) => t.prisma.professionalProfile.findUniqueOrThrow({ where: { userId } });
  const suspended = async (pro: string) => !!(await profile(pro)).suspendedUntil;
  const activeJobs = async (pro: string) => (await (await t.as(pro)).get('/users/me')).body.professional.activeJobs;
  const notified = (userId: string, type: string) =>
    t.prisma.notification.count({ where: { userId, data: { path: ['type'], equals: type } } });
  const missed = async (b: { client: string; id: string }) =>
    expect((await post(b.client, b.id, 'incidents', { type: 'NO_SHOW' })).status).toBe(201);
  const aDayLater = (pro: string) => t.prisma.incident.updateMany({ where: { professionalId: pro }, data: { createdAt: ago(25 * HOUR) } });
  const closeDue = () => t.app.get(BookingsService).processAutoComplete();
  const settleDue = () => t.app.get(NoShowsService).processUnanswered();

  describe('finishing', () => {
    it('the client finishes it alone: completed at once, and the professional is told and has nothing to do', async () => {
      const b = await booked();
      expect((await post(b.client, b.id, 'confirm')).body.status).toBe('COMPLETED');
      expect(await orderStatus(b.orderId)).toBe('COMPLETED');
      expect(await notified(b.pro, 'review.available')).toBe(1);
      expect((await post(b.pro, b.id, 'done')).status).toBe(409);
      expect((await post(b.pro, b.id, 'reviews', { stars: 5 })).status).toBe(201);
    });

    it('nobody finishes it before the booked day, and anyone can from its first minute in Brasília', async () => {
      const b = await booked();
      await set(b.id, { scheduledStart: new Date(Date.now() + 25 * HOUR) });
      expect((await post(b.pro, b.id, 'done')).status).toBe(400);
      expect((await post(b.client, b.id, 'confirm')).status).toBe(400);
      expect((await (await t.as(b.pro)).get(`/bookings/${b.id}`)).body.finishFrom).toMatch(/T03:00:00\.000Z$/);

      // Late tonight in Brasília: already today, although it is tomorrow in UTC.
      const today = new Date(Date.now() - 3 * HOUR).toISOString().slice(0, 10);
      await set(b.id, { scheduledStart: new Date(`${today}T23:59:00-03:00`) });
      expect((await post(b.pro, b.id, 'done')).status).toBe(201);
    });

    it('the slot is free as soon as the professional finishes, and the client disagrees only once', async () => {
      const b = await booked();
      expect((await post(b.client, b.id, 'not-done')).status).toBe(409);
      expect(await activeJobs(b.pro)).toBe(1);
      expect((await post(b.pro, b.id, 'done')).status).toBe(201);
      expect(await activeJobs(b.pro)).toBe(0);
      expect(await notified(b.client, 'booking.completed')).toBe(1);

      expect((await post(b.client, b.id, 'not-done')).body).toMatchObject({ status: 'SCHEDULED', completedByProAt: null });
      expect(await activeJobs(b.pro)).toBe(0);
      expect(await notified(b.pro, 'booking.not_done')).toBe(1);

      expect((await post(b.pro, b.id, 'done')).status).toBe(201);
      expect((await post(b.client, b.id, 'not-done')).status).toBe(409);
      expect((await post(b.client, b.id, 'cancel', { reason: 'Não quero mais' })).status).toBe(409);
      await set(b.id, { completedByProAt: ago(3 * DAY + HOUR) });
      await closeDue();
      expect((await row(b.id)).status).toBe('COMPLETED');
    });

    it('a busy professional is available again when they finish one', async () => {
      const first = await booked();
      const second = await booked(first);
      await booked(first);
      expect((await profile(first.pro)).status).toBe('BUSY');
      await post(first.pro, second.id, 'done');
      expect((await profile(first.pro)).status).toBe('AVAILABLE');
    });

    it('the lists give the app what it needs to keep each order in one place: booked, then over', async () => {
      const b = await booked();
      const order = async () => (await (await t.as(b.client)).get('/orders')).body[0];
      const service = async () => (await (await t.as(b.client)).get('/bookings?as=client')).body[0];
      expect(await order()).toMatchObject({ status: 'CLOSED' });
      expect(await service()).toMatchObject({ id: b.id, orderId: (await order()).id, status: 'SCHEDULED', completedAt: null });
      await post(b.client, b.id, 'confirm');
      expect(await order()).toMatchObject({ status: 'COMPLETED' });
      expect(await service()).toMatchObject({ status: 'COMPLETED', completedAt: (await row(b.id)).completedAt!.toISOString() });
    });
  });

  describe('closing by itself', () => {
    it('3 days after the professional finished, or 7 after the booked time when nobody did', async () => {
      const cases = [
        ['COMPLETED', { completedByProAt: ago(3 * DAY + HOUR) }],
        ['SCHEDULED', { scheduledStart: ago(8 * DAY), completedByProAt: ago(2 * DAY) }],
        ['COMPLETED', { scheduledStart: ago(7 * DAY + HOUR) }],
        ['SCHEDULED', { scheduledStart: ago(6 * DAY) }],
        // The client said it was not finished: the 7 days count from there, and then it ends too.
        ['SCHEDULED', { scheduledStart: ago(8 * DAY), notDoneAt: ago(2 * DAY) }],
        ['COMPLETED', { scheduledStart: ago(9 * DAY), notDoneAt: ago(7 * DAY + HOUR) }],
      ] as const;
      const services: string[] = [];
      for (const [, data] of cases) {
        const { id } = await booked();
        await set(id, data);
        services.push(id);
      }
      await closeDue();
      for (const [i, [status]] of cases.entries()) expect([i, (await row(services[i])).status]).toEqual([i, status]);
      expect(await row(services[0])).toMatchObject({ confirmedByClientAt: null, completedAt: expect.any(Date) });
    });

    it('both are reminded the next day and the day before it closes, only while nobody finished it', async () => {
      const [nextDay, closing, finished] = [await booked(), await booked(), await booked()];
      await flow.arrive(nextDay.id, 25);
      await flow.arrive(closing.id, 6 * 24 + 1);
      await flow.arrive(finished.id, 25);
      await post(finished.pro, finished.id, 'done');
      for (let i = 0; i < 2; i++) await t.app.get(BookingsService).processReminders();
      for (const user of [nextDay.client, nextDay.pro, closing.client, closing.pro])
        expect(await notified(user, 'booking.reminder')).toBe(1);
      expect(await notified(finished.client, 'booking.reminder')).toBe(0);
    });
  });

  describe('"Não veio" and "Eu fui"', () => {
    it('counts only after 24 h without an answer, and two clients suspend', async () => {
      const first = await booked();
      const second = await booked(first);
      await missed(first);
      await missed(second);
      expect(await notified(first.pro, 'booking.no_show')).toBe(2);
      await settleDue();
      expect((await noShowOf(first.id)).status).toBe('OPEN');
      expect(await suspended(first.pro)).toBe(false);

      await aDayLater(first.pro);
      await settleDue();
      expect((await noShowOf(second.id)).status).toBe('CONFIRMED');
      expect(await suspended(first.pro)).toBe(true);
      expect((await post(first.pro, first.id, 'contest')).status).toBe(409);
    });

    it('the same client twice does not suspend anyone', async () => {
      const b = await booked();
      const { booking } = await flow.booking(b.client, b.pro, b.category, await fx.address(b.client));
      await flow.arrive(booking.id);
      await missed(b);
      await missed({ client: b.client, id: booking.id });
      await aDayLater(b.pro);
      await settleDue();
      expect(await t.prisma.incident.count({ where: { professionalId: b.pro, status: 'CONFIRMED' } })).toBe(2);
      expect(await suspended(b.pro)).toBe(false);
    });

    it('finishing does not escape it: the client can still say they did not come, and the order opens again', async () => {
      const b = await booked();
      await post(b.pro, b.id, 'done');
      await missed(b);
      expect(await orderStatus(b.orderId)).toBe('OPEN');
      await set(b.id, { completedByProAt: ago(4 * DAY) });
      await closeDue();
      expect((await row(b.id)).status).toBe('NO_SHOW');
    });

    it('contested, it does not count until the admin decides, and the admin history keeps what was done', async () => {
      const first = await booked();
      const second = await booked(first);
      for (const b of [first, second]) {
        await missed(b);
        expect((await post(b.pro, b.id, 'contest')).status).toBe(201);
      }
      expect((await post(first.pro, first.id, 'contest')).status).toBe(409);
      expect((await (await t.as(first.pro)).get(`/bookings/${first.id}`)).body.noShow.status).toBe('CONTESTED');
      await aDayLater(first.pro);
      await settleDue();
      expect((await noShowOf(first.id)).status).toBe('CONTESTED');

      const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
      expect((await admin.get('/admin/dashboard')).body.pending.noShows).toBeGreaterThanOrEqual(2);
      const [one, two] = [(await noShowOf(first.id)).id, (await noShowOf(second.id)).id];
      const listed = (await admin.get('/admin/no-shows')).body.find((n: { id: string }) => n.id === one);
      expect(listed).toMatchObject({
        professional: { id: first.pro },
        client: { id: first.client },
        contestedByClient: 1,
        dismissedByClient: 0,
        service: { order: { description: expect.any(String) } },
      });

      const chat = (await admin.get(`/admin/no-shows/${one}/messages`)).body as { by: string }[];
      expect(new Set(chat.map((m) => m.by))).toEqual(new Set(['client', 'professional']));
      expect((await admin.get('/admin/actions')).body[0]).toMatchObject({ action: 'no_show.chat_opened', subjectId: first.pro });

      // They went: it never counts, and only they can review.
      expect((await admin.patch(`/admin/no-shows/${one}`).send({ status: 'DISMISSED', note: 'Tem foto do serviço' })).status).toBe(200);
      expect((await admin.patch(`/admin/no-shows/${one}`).send({ status: 'CONFIRMED' })).status).toBe(409);
      expect((await admin.get('/admin/actions')).body[0]).toMatchObject({ action: 'no_show.dismissed', note: 'Tem foto do serviço' });
      expect((await post(first.client, first.id, 'reviews', { stars: 1 })).status).toBe(400);
      expect((await post(first.pro, first.id, 'reviews', { stars: 1 })).status).toBe(201);

      // They did not go: it counts, but it is the only one.
      expect((await admin.patch(`/admin/no-shows/${two}`).send({ status: 'CONFIRMED' })).status).toBe(200);
      expect((await post(second.pro, second.id, 'reviews', { stars: 1 })).status).toBe(400);
      expect(await suspended(first.pro)).toBe(false);
      expect(await notified(first.pro, 'booking.no_show_decided')).toBe(2);

      const third = await booked(first);
      await missed(third);
      await post(third.pro, third.id, 'contest');
      await admin.patch(`/admin/no-shows/${(await noShowOf(third.id)).id}`).send({ status: 'CONFIRMED' });
      expect(await suspended(first.pro)).toBe(true);
    });

    it('the admin reads the chat only of a contested no-show, and nobody else reads any', async () => {
      const b = await booked();
      await missed(b);
      const { id } = await noShowOf(b.id);
      expect((await (await t.as(await fx.admin(), ADMIN_CLAIMS)).get(`/admin/no-shows/${id}/messages`)).status).toBe(404);
      await post(b.pro, b.id, 'contest');
      expect((await (await t.as(b.pro)).get(`/admin/no-shows/${id}/messages`)).status).toBe(403);
    });
  });
});
