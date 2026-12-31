import { ADMIN_CLAIMS, createTestApp, type TestApp } from '../support/app';
import { Fixtures } from '../support/fixtures';

/** Perfil > Dar feedback: stars and an optional comment about the app, read only on the admin site. */
describe('Feedback about the app', () => {
  let t: TestApp;
  let fx: Fixtures;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
  });

  beforeEach(() => t.prisma.feedback.deleteMany());
  afterAll(() => t.close());

  const admin = async () => t.as(await fx.admin(), ADMIN_CLAIMS);

  it('is sent with stars and an optional comment, and the admin reads who sent it, newest first', async () => {
    const client = await fx.user('Ana Cliente');
    const pro = await fx.professional(await fx.category(), 'Beto Profissional');
    expect((await (await t.as(client)).post('/feedback').send({ stars: 5, comment: '  Muito fácil de usar!  ' })).status).toBe(201);
    expect((await (await t.as(pro)).post('/feedback').send({ stars: 2, comment: '   ' })).status).toBe(201);

    const all = await (await admin()).get('/admin/feedback');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(2);
    expect(all.body.summary).toMatchObject({ count: 2, average: 3.5 });
    expect(all.body.items).toEqual([
      expect.objectContaining({
        stars: 2,
        comment: null,
        user: expect.objectContaining({ id: pro, professional: { city: expect.any(String) } }),
      }),
      expect.objectContaining({
        stars: 5,
        comment: 'Muito fácil de usar!',
        user: expect.objectContaining({ id: client, professional: null }),
      }),
    ]);
  });

  it('is accepted once every 24 hours per person, also when sent twice at the same time', async () => {
    const user = await fx.user();
    const as = await t.as(user);
    expect((await as.get('/feedback/me')).body).toEqual({ nextAt: null });

    const both = await Promise.all([as.post('/feedback').send({ stars: 5 }), as.post('/feedback').send({ stars: 5 })]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(both.find((r) => r.status === 409)!.body.code).toBe('feedback_too_soon');
    const { createdAt } = await t.prisma.feedback.findFirstOrThrow({ where: { userId: user } });
    expect((await as.get('/feedback/me')).body.nextAt).toBe(new Date(createdAt.getTime() + 24 * 3600_000).toISOString());
    // Someone else is not held back by it.
    expect((await (await t.as(await fx.user())).post('/feedback').send({ stars: 4 })).status).toBe(201);

    await t.prisma.feedback.updateMany({ where: { userId: user }, data: { createdAt: new Date(Date.now() - 24 * 3600_000 - 1000) } });
    expect((await as.get('/feedback/me')).body).toEqual({ nextAt: null });
    expect((await as.post('/feedback').send({ stars: 3 })).status).toBe(201);
  });

  it('is filtered by stars and paged, and the average stays that of everyone', async () => {
    const user = await fx.user();
    await t.prisma.feedback.createMany({ data: [1, 5, 5, 5].map((stars) => ({ userId: user, stars })) });
    const a = await admin();
    const five = await a.get('/admin/feedback?stars=5&pageSize=2&page=2');
    expect(five.body.items).toHaveLength(1);
    expect(five.body).toMatchObject({ total: 3, page: 2, summary: { count: 4, average: 4 } });
    expect((await a.get('/admin/feedback?stars=6')).status).toBe(400);
  });

  it('with nothing sent there is no average', async () => {
    expect((await (await admin()).get('/admin/feedback')).body).toMatchObject({
      items: [],
      total: 0,
      summary: { count: 0, average: null },
    });
  });

  it.each([{}, { stars: 0 }, { stars: 6 }, { stars: 4.5 }, { stars: 5, comment: 'a'.repeat(1001) }])('refuses %j', async (body) => {
    expect((await (await t.as(await fx.user())).post('/feedback').send(body)).status).toBe(400);
  });

  it('leaves with the account', async () => {
    const user = await fx.user();
    await (await t.as(user)).post('/feedback').send({ stars: 1, comment: 'Meu telefone é 32 99999-0000' });
    expect((await (await t.as(user)).delete('/users/me')).status).toBe(204);
    expect(await t.prisma.feedback.count({ where: { userId: user } })).toBe(0);
  });
});
