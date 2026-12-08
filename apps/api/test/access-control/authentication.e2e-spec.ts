import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createTestApp, type TestApp } from '../support/app';

const id = randomUUID();

/** Every route that needs a signed-in user. The ids do not exist: the token check comes first. */
const PROTECTED: [method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string][] = [
  ['get', '/auth/session'],
  ['get', '/users/me'],
  ['patch', '/users/me'],
  ['delete', '/users/me'],
  ['get', '/users/me/export'],
  ['get', '/users/me/addresses'],
  ['post', '/users/me/addresses'],
  ['get', '/users/me/addresses/cep/36700100'],
  ['patch', `/users/me/addresses/${id}`],
  ['delete', `/users/me/addresses/${id}`],
  ['post', '/orders'],
  ['get', '/orders'],
  ['get', '/orders/available'],
  ['get', `/orders/${id}`],
  ['post', `/orders/${id}/cancel`],
  ['post', `/orders/${id}/quotes`],
  ['get', `/orders/${id}/quotes`],
  ['get', '/quotes/mine'],
  ['post', `/quotes/${id}/accept`],
  ['post', `/quotes/${id}/reject`],
  ['post', `/quotes/${id}/withdraw`],
  ['get', '/bookings'],
  ['get', `/bookings/${id}`],
  ['post', `/bookings/${id}/start`],
  ['post', `/bookings/${id}/done`],
  ['post', `/bookings/${id}/confirm`],
  ['post', `/bookings/${id}/incidents`],
  ['post', `/bookings/${id}/cancel`],
  ['post', `/bookings/${id}/reviews`],
  ['get', `/users/${id}/reviews`],
  ['get', '/conversations'],
  ['post', '/conversations'],
  ['get', `/conversations/${id}/messages`],
  ['post', `/conversations/${id}/messages`],
  ['post', `/conversations/${id}/photos/upload-url`],
  ['post', '/professionals'],
  ['get', '/professionals/me'],
  ['post', '/professionals/me/verification/upload-urls'],
  ['post', '/professionals/me/verification'],
  ['get', `/professionals/${id}`],
  ['get', `/admin/verifications/${id}/files`],
  ['get', '/notifications'],
];

describe('Authentication', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(() => t.close());

  it.each(PROTECTED)('%s %s without a token is 401', async (method, path) => {
    expect((await request(t.app.getHttpServer())[method](path)).status).toBe(401);
  });

  it.each(PROTECTED)('%s %s with a token signed by another key is 401', async (method, path) => {
    const token = await t.foreignToken(randomUUID());
    expect((await request(t.app.getHttpServer())[method](path).set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  it('a deleted account cannot use its token', async () => {
    const userId = randomUUID();
    await t.prisma.user.create({ data: { id: userId, deletedAt: new Date() } });
    expect((await (await t.as(userId)).get('/users/me')).status).toBe(401);
  });

  it('the first request with a valid token creates the user', async () => {
    const userId = randomUUID();
    expect((await (await t.as(userId)).get('/users/me')).status).toBe(200);
    expect(await t.prisma.user.count({ where: { id: userId } })).toBe(1);
  });

  it('a new account is onboarded once it has a name, an e-mail and an address', async () => {
    const userId = randomUUID();
    const api = await t.as(userId);
    const me = await api.get('/users/me');
    expect(me.body).toMatchObject({ name: null, email: null, onboarded: false });

    const email = `nova.${Date.now()}@email.com`;
    const profile = await api.patch('/users/me').send({ name: '  Nova   Cliente ', email: `  ${email.toUpperCase()} ` });
    expect(profile.status).toBe(200);
    expect(profile.body).toMatchObject({ name: 'Nova Cliente', email });
    expect((await api.get('/users/me')).body.onboarded).toBe(false);

    const address = await api.post('/users/me/addresses').send({ zipCode: '36700100', number: '10', latitude: -21.5297, longitude: -42.6432 });
    expect(address.status).toBe(201);
    expect((await api.get('/users/me')).body.onboarded).toBe(true);

    // The only address cannot be deleted, so the account stays onboarded.
    expect((await api.delete(`/users/me/addresses/${address.body.id}`)).status).toBe(409);
  });

  it('an e-mail already used by another account is refused with 409', async () => {
    const email = `repetido.${Date.now()}@email.com`;
    expect((await (await t.as(randomUUID())).patch('/users/me').send({ email })).status).toBe(200);
    const res = await (await t.as(randomUUID())).patch('/users/me').send({ email });
    expect(res.status).toBe(409);
  });
});
