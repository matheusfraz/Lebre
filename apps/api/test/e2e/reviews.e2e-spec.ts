import { RankingService } from '../../src/modules/ranking/ranking.service';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

const DAY = 24 * 3600_000;

/**
 * Both sides review a finished job: the client rates the professional (stars and a comment), the
 * professional rates the client with stars only. Reviews show at once, except the
 * professional's while the client has not answered that the service is finished. A client's average shows to professionals only from 3 ratings ("Novo no Lebre" before that).
 */
describe('Reviews and client ratings', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });

  afterAll(() => t.close());

  async function completedJob() {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Profissional');
    const { booking } = await flow.booking(client, pro, category, address);
    await flow.complete(client, pro, booking.id);
    return { category, client, address, pro, booking };
  }

  const review = async (userId: string, bookingId: string, body: object) =>
    (await t.as(userId)).post(`/bookings/${bookingId}/reviews`).send(body);

  it('each review shows at once, and the professional rates the client with stars only', async () => {
    const { client, pro, booking } = await completedJob();
    expect((await review(client, booking.id, { stars: 5, comment: 'Caprichou muito' })).status).toBe(201);
    expect((await (await t.as(pro)).get('/users/me/reviews')).body).toMatchObject({
      count: 1,
      waiting: 0,
      reviews: [{ stars: 5, comment: 'Caprichou muito', about: 'PROFESSIONAL' }],
    });
    expect((await (await t.as(client)).get(`/professionals/${pro}`)).body.reviews).toHaveLength(1);
    expect((await (await t.as(pro)).get(`/bookings/${booking.id}`)).body.reviews).toEqual([
      { authorId: client, stars: 5, comment: 'Caprichou muito' },
    ]);

    expect((await review(pro, booking.id, { stars: 4, comment: 'Ótimo cliente' })).status).toBe(400);
    expect((await review(pro, booking.id, { stars: 4 })).status).toBe(201);
    expect((await review(pro, booking.id, { stars: 1 })).status).toBe(409);
    expect((await (await t.as(client)).get('/users/me/reviews')).body).toMatchObject({
      asClient: { average: null, count: 1 },
      reviews: [{ stars: 4, comment: null, about: 'CLIENT' }],
    });
  });

  describe('while the professional waits for the client', () => {
    async function finishedByPro() {
      const category = await fx.category();
      const client = await fx.user('Cliente');
      const pro = await fx.professional(category, 'Profissional');
      const { booking } = await flow.booking(client, pro, category, await fx.address(client));
      expect((await review(client, booking.id, { stars: 5 })).status).toBe(400);
      await flow.start(pro, booking.id);
      expect((await review(pro, booking.id, { stars: 5 })).status).toBe(400);
      expect((await (await t.as(pro)).post(`/bookings/${booking.id}/done`)).status).toBe(201);
      return { client, pro, id: booking.id };
    }
    const seen = async (userId: string, id: string) => (await (await t.as(userId)).get(`/bookings/${id}`)).body;

    it("the professional's review is kept from the client, whose own review completes the service and shows both", async () => {
      const { client, pro, id } = await finishedByPro();
      expect((await review(pro, id, { stars: 2 })).status).toBe(201);
      expect((await seen(client, id)).reviews).toEqual([]);
      expect((await (await t.as(client)).get('/users/me/reviews')).body).toMatchObject({ waiting: 1, reviews: [], asClient: { count: 0 } });
      expect((await seen(pro, id)).reviews).toEqual([{ authorId: pro, stars: 2, comment: null }]);

      expect((await review(client, id, { stars: 5 })).status).toBe(201);
      const after = await seen(client, id);
      expect(after).toMatchObject({ status: 'COMPLETED', confirmedByClientAt: expect.any(String) });
      expect(after.reviews).toHaveLength(2);
      expect((await (await t.as(client)).get('/users/me/reviews')).body).toMatchObject({ waiting: 0, asClient: { count: 1 } });
    });

    it('the client completes it without reviewing, and still can for 7 days', async () => {
      const { client, pro, id } = await finishedByPro();
      await review(pro, id, { stars: 4 });
      expect((await (await t.as(client)).post(`/bookings/${id}/confirm`)).status).toBe(201);
      expect((await seen(client, id)).reviews).toEqual([{ authorId: pro, stars: 4, comment: null }]);
      expect((await review(client, id, { stars: 5 })).status).toBe(201);
    });

    it('"Ainda não terminou" erases it, and it is asked again at the end', async () => {
      const { client, pro, id } = await finishedByPro();
      await review(pro, id, { stars: 1 });
      expect((await (await t.as(client)).post(`/bookings/${id}/not-done`)).status).toBe(201);
      expect((await seen(pro, id)).reviews).toEqual([]);
      expect((await review(pro, id, { stars: 1 })).status).toBe(400);
      await (await t.as(pro)).post(`/bookings/${id}/done`);
      expect((await review(pro, id, { stars: 5 })).status).toBe(201);
    });

    it('two reviews by the client at the same moment: only one stays', async () => {
      const { client, id } = await finishedByPro();
      const both = await Promise.all([review(client, id, { stars: 5 }), review(client, id, { stars: 1 })]);
      expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    });
  });

  it('7 days after the service nobody can review any more', async () => {
    const { client, pro, booking } = await completedJob();
    const ended = new Date(Date.now() - 8 * DAY);
    await t.prisma.booking.update({ where: { id: booking.id }, data: { completedAt: ended } });
    for (const user of [client, pro]) expect((await review(user, booking.id, { stars: 1 })).status).toBe(400);
    expect((await (await t.as(pro)).get(`/bookings/${booking.id}`)).body.reviewUntil).toBe(
      new Date(ended.getTime() + 7 * DAY).toISOString(),
    );
  });

  it('the ranking counts only reviews of the professional work', async () => {
    const { client, pro, booking } = await completedJob();
    expect((await review(client, booking.id, { stars: 1 })).status).toBe(201);
    expect((await review(pro, booking.id, { stars: 5 })).status).toBe(201);
    await t.app.get(RankingService).refreshMetrics();
    const metrics = await t.prisma.professionalMetrics.findUniqueOrThrow({ where: { professionalId: pro } });
    expect(metrics.ratingCount).toBe(1);
    // The 5 stars the professional gave the client do not count for the professional.
    expect(metrics.adjustedRating).toBeCloseTo((1 + 4 * 5) / 6);
  });

  it('people see the real average, never the adjusted one, and no rating before the first review', async () => {
    const { category, client, pro, booking } = await completedJob();
    const asClient = await t.as(client);
    await asClient.put(`/professionals/${pro}/favorite`);
    const { cityId } = await t.prisma.professionalProfile.findUniqueOrThrow({ where: { userId: pro } });
    const shown = async () => {
      await t.app.get(RankingService).refreshMetrics();
      const favorites = (await asClient.get('/professionals/favorites')).body;
      const nearby = (await asClient.get(`/professionals?categoryId=${category}&cityId=${cityId}`)).body;
      const profile = (await asClient.get(`/professionals/${pro}`)).body;
      const mine = (await (await t.as(pro)).get('/professionals/me')).body;
      const quotes = (await asClient.get(`/orders/${booking.orderId}/quotes`)).body;
      return {
        cards: [favorites[0], nearby[0]].map(({ rating, ratingCount }) => ({ rating, ratingCount })),
        metrics: [profile.metrics, mine.metrics, quotes[0].professional.metrics],
      };
    };

    const none = { rating: null, ratingCount: 0 };
    const noMetrics = { averageRating: null, ratingCount: 0 };
    expect(await shown()).toEqual({ cards: [none, none], metrics: [noMetrics, noMetrics, noMetrics] });

    await review(client, booking.id, { stars: 5 });
    await review(pro, booking.id, { stars: 4 });
    const five = { rating: 5, ratingCount: 1 };
    const fiveMetrics = { averageRating: 5, ratingCount: 1 };
    expect(await shown()).toEqual({ cards: [five, five], metrics: [fiveMetrics, fiveMetrics, fiveMetrics] });
  });

  it('professionals see the client average from 3 ratings, "Novo no Lebre" before', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const stars = [5, 4, 3];
    for (const [i, s] of stars.entries()) {
      const pro = await fx.professional(category, `Avaliador${i}`);
      const { booking } = await flow.booking(client, pro, category, address);
      await flow.complete(client, pro, booking.id);
      expect((await review(client, booking.id, { stars: 5 })).status).toBe(201);
      expect((await review(pro, booking.id, { stars: s })).status).toBe(201);

      const viewer = await fx.professional(category, `Viu${i}`);
      const order = await flow.openOrder(client, category, address);
      const seen = await (await t.as(viewer)).get(`/orders/${order.id}`);
      const expected = i + 1 < 3 ? { average: null, count: i + 1 } : { average: 4, count: 3 };
      expect(seen.body.clientRating).toEqual(expected);
      const available = (await (await t.as(viewer)).get('/orders/available')).body as {
        id: string;
        clientRating: unknown;
        client: unknown;
      }[];
      expect(available.find((o) => o.id === order.id)?.clientRating).toEqual(expected);
      // Like ride apps: the client's first name only, never the full name.
      expect(available.find((o) => o.id === order.id)?.client).toEqual({ firstName: 'Cliente', photoUrl: null, deletedAt: null });
      expect(seen.body.client).toEqual({ firstName: 'Cliente', photoUrl: null, deletedAt: null });
      // The client does not get their own rating on the order.
      const own = (await (await t.as(client)).get(`/orders/${order.id}`)).body;
      expect(own.clientRating).toBeNull();
      expect(own.client).toBeNull();
      await (await t.as(client)).post(`/orders/${order.id}/cancel`);
    }
  });
});
