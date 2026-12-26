import { NotificationsService } from '../../src/modules/notifications/notifications.service';
import { RealtimeService } from '../../src/realtime/realtime.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

const DAY = 24 * 3600_000;

/** The list behind the bell of the home screen, and what counts as new in it. */
describe('List of notifications', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => t.close());

  type Row = { id: string; title: string; body: string; data: { type: string; bookingId?: string }; createdAt: string; unread: boolean };
  const list = async (userId: string): Promise<Row[]> => (await (await t.as(userId)).get('/notifications')).body;
  const seen = async (userId: string, until: string | Date) => (await t.as(userId)).post('/notifications/seen').send({ until });
  const add = (userId: string, title: string, ageMs: number, type = 'booking.reminder') =>
    t.prisma.notification.create({ data: { userId, title, body: 'x', data: { type }, createdAt: new Date(Date.now() - ageMs) } });

  it('shows only mine, newest first, from the last 30 days and without chat messages', async () => {
    const [me, other] = [await fx.user('Ana'), await fx.user('Bia')];
    await add(me, 'antiga', 31 * DAY);
    await add(me, 'mês', 29 * DAY);
    await add(me, 'hoje', 1000);
    await add(me, 'chat', 500, 'message.created');
    await add(other, 'dela', 1000);
    expect((await list(me)).map((n) => [n.title, n.unread])).toEqual([
      ['hoje', true],
      ['mês', true],
    ]);
  });

  it('what was on screen stops being new, and one that arrived meanwhile stays new', async () => {
    const [me, other] = [await fx.user('Ana'), await fx.user('Bia')];
    await add(me, 'primeira', 5000);
    await add(other, 'dela', 5000);
    const [first] = await list(me);
    await add(me, 'segunda', 0);
    expect((await seen(me, first.createdAt)).status).toBe(204);
    expect((await list(me)).map((n) => [n.title, n.unread])).toEqual([
      ['segunda', true],
      ['primeira', false],
    ]);
    expect((await list(other))[0].unread).toBe(true);

    // Another phone with an older list open does not bring them back, and a date ahead does not hide what comes next.
    expect((await seen(me, new Date(Date.now() - DAY))).status).toBe(204);
    expect((await list(me))[1].unread).toBe(false);
    expect((await seen(me, new Date(Date.now() + DAY))).status).toBe(204);
    await add(me, 'terceira', -50);
    expect((await list(me)).map((n) => n.unread)).toEqual([true, false, false]);
    expect((await seen(me, 'ontem')).status).toBe(400);
  });

  it('whoever has the app open is told at once, even without a phone registered, and not of chat messages', async () => {
    const me = await fx.user('Ana');
    await t.app.get(NotificationsService).processQueue();
    const emit = jest.spyOn(t.app.get(RealtimeService), 'emitToUsers');
    const told = () => emit.mock.calls.filter(([users, event]) => event === 'notification.created' && users.includes(me)).length;
    await add(me, 'chat', 0, 'message.created');
    await t.app.get(NotificationsService).processQueue();
    expect(told()).toBe(0);
    await add(me, 'aviso', 0);
    await t.app.get(NotificationsService).processQueue();
    await t.app.get(NotificationsService).processQueue();
    expect(told()).toBe(1);
  });

  describe('a review received', () => {
    async function underWay() {
      const category = await fx.category();
      const client = await fx.user('Ana Souza');
      const pro = await fx.professional(category, 'Guilherme Castro');
      const { booking } = await flow.booking(client, pro, category, await fx.address(client));
      await flow.start(pro, booking.id);
      expect((await (await t.as(pro)).post(`/bookings/${booking.id}/done`)).status).toBe(201);
      return { client, pro, id: booking.id };
    }
    const review = async (userId: string, id: string, stars: number) =>
      expect((await (await t.as(userId)).post(`/bookings/${id}/reviews`).send({ stars })).status).toBe(201);
    const about = async (userId: string) =>
      (await list(userId)).filter((n) => n.data.type.startsWith('review.')).map((n) => [n.data.type, n.body, n.data.bookingId]);

    it('the review that completes the service is told once, with its stars', async () => {
      const { client, pro, id } = await underWay();
      await review(client, id, 5);
      expect(await about(pro)).toEqual([['review.received', 'Ana te deu 5 estrelas', id]]);
      await review(pro, id, 1);
      expect(await about(client)).toEqual([['review.received', 'Guilherme te deu 1 estrela', id]]);
    });

    it("the professional's kept review is not told before the service is completed", async () => {
      const { client, pro, id } = await underWay();
      await review(pro, id, 2);
      expect(await about(client)).toEqual([]);
      expect((await (await t.as(client)).post(`/bookings/${id}/confirm`)).status).toBe(201);
      expect(await about(client)).toEqual([]);
      await review(client, id, 4);
      expect((await about(pro))[0]).toEqual(['review.received', 'Ana te deu 4 estrelas', id]);
    });
  });
});
