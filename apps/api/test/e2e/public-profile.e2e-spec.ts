import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

/** Tapping the author of a review opens their public profile: city only (never the street) and the rating as a client. */
describe('Public profile of a review author', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });

  afterAll(() => t.close());

  it('reviews carry the author, whose profile shows the city and the rating as a client', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client, 'Rua Secreta, 77');
    const pro = await fx.professional(category, 'Profissional');
    const { booking } = await flow.booking(client, pro, category, address);
    await flow.complete(client, pro, booking.id);
    expect((await (await t.as(client)).post(`/bookings/${booking.id}/reviews`).send({ stars: 5, comment: 'Muito bom' })).status).toBe(201);
    expect((await (await t.as(pro)).post(`/bookings/${booking.id}/reviews`).send({ stars: 4 })).status).toBe(201);

    const visitor = await fx.user('Visitante');
    const proProfile = await (await t.as(visitor)).get(`/professionals/${pro}`);
    expect(proProfile.body.reviews[0].author).toMatchObject({ id: client, photoUrl: null, isProfessional: false });
    // The professional profile carries their rating as a client too.
    expect(proProfile.body.asClient).toEqual({ average: null, count: 0 });

    const res = await (await t.as(visitor)).get(`/users/${client}/profile`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: client,
      city: 'Leopoldina',
      asClient: { average: null, count: 1 },
      completedAsClient: 1,
      isProfessional: false,
    });
    expect(JSON.stringify(res.body)).not.toContain('Rua Secreta');
    expect(res.body).not.toHaveProperty('email');
    expect(res.body).not.toHaveProperty('phone');

    // The app opens the professional profile for them instead.
    expect((await (await t.as(visitor)).get(`/users/${pro}/profile`)).body.isProfessional).toBe(true);
  });

  it('a deleted account is not found', async () => {
    const gone = await fx.user('Excluído');
    await t.prisma.user.update({ where: { id: gone }, data: { name: null, deletedAt: new Date() } });
    expect((await (await t.as(await fx.user())).get(`/users/${gone}/profile`)).status).toBe(404);
  });
});
