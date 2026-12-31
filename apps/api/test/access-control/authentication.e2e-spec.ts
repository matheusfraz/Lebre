import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createTestApp, type TestApp } from '../support/app';
import { testPhone } from '../support/fixtures';

const id = randomUUID();

/** Every route that needs a signed-in user. The ids do not exist: the token check comes first. */
const PROTECTED: [method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string][] = [
  ['get', '/auth/session'],
  ['get', '/users/me'],
  ['patch', '/users/me'],
  ['get', '/cities?q=leo'],
  ['post', '/users/me/phone/confirm'],
  ['delete', '/users/me'],
  ['get', '/users/me/export'],
  ['get', `/users/${id}/profile`],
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
  ['post', `/bookings/${id}/not-done`],
  ['post', `/bookings/${id}/done`],
  ['post', `/bookings/${id}/confirm`],
  ['post', `/bookings/${id}/start`],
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
  ['post', '/notifications/seen'],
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

  it('a new account starts with the e-mail it signed in with, and is onboarded once it has a name, a phone and an address', async () => {
    const userId = randomUUID();
    const email = `nova.${Date.now()}@email.com`;
    const api = await t.as(userId, { email: email.toUpperCase() });
    const me = await api.get('/users/me');
    expect(me.body).toMatchObject({ name: null, email, phone: null, phoneVerifiedAt: null, onboarded: false });

    const profile = await api.patch('/users/me').send({ name: '  Nova   Cliente ', phone: '(32) 99876-5432' });
    expect(profile.status).toBe(200);
    expect(profile.body).toMatchObject({ name: 'Nova Cliente', phone: '+5532998765432', phoneVerifiedAt: null });
    expect((await api.get('/users/me')).body.onboarded).toBe(false);

    const address = await api
      .post('/users/me/addresses')
      .send({ zipCode: '36700100', number: '10', latitude: -21.5297, longitude: -42.6432 });
    expect(address.status).toBe(201);
    expect((await api.get('/users/me')).body.onboarded).toBe(true);

    // The only address cannot be deleted, so the account stays onboarded.
    expect((await api.delete(`/users/me/addresses/${address.body.id}`)).status).toBe(409);
  });

  it('the e-mail is the sign-in, so it cannot be changed through the profile', async () => {
    const res = await (await t.as(randomUUID())).patch('/users/me').send({ email: `outro.${Date.now()}@email.com` });
    expect(res.status).toBe(400);
  });

  it('only a Brazilian mobile number with area code is accepted', async () => {
    const api = await t.as(randomUUID());
    for (const phone of ['98765-4321', '(32) 3441-1234', '+1 415 555 0100']) {
      expect((await api.patch('/users/me').send({ phone })).status).toBe(400);
    }
  });

  describe('one account per phone', () => {
    const save = async (userId: string, body: { phone: string; name?: string }) => (await t.as(userId)).patch('/users/me').send(body);
    const phoneOf = async (userId: string) => (await t.prisma.user.findUniqueOrThrow({ where: { id: userId } })).phone;

    it('a number another account has is refused, however it is typed, and nothing else is saved', async () => {
      const phone = testPhone();
      const [owner, other] = [randomUUID(), randomUUID()];
      expect((await save(owner, { phone })).status).toBe(200);
      const digits = phone.slice(3);
      for (const typed of [phone, digits, `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`]) {
        const res = await save(other, { name: 'Outra Pessoa', phone: typed });
        expect([res.status, res.body.code]).toEqual([409, 'phone_in_use']);
      }
      expect(await t.prisma.user.findUniqueOrThrow({ where: { id: other } })).toMatchObject({ name: null, phone: null });
      expect(await phoneOf(owner)).toBe(phone);
    });

    it('three accounts saving the same number at once: only one gets it', async () => {
      const phone = testPhone();
      const ids = [randomUUID(), randomUUID(), randomUUID()];
      // The accounts exist already, so only the phone is disputed.
      for (const userId of ids) await (await t.as(userId)).get('/users/me');
      const answers = await Promise.all(ids.map((userId) => save(userId, { phone })));
      expect(answers.map((res) => res.status).sort()).toEqual([200, 409, 409]);
      expect(await t.prisma.user.count({ where: { phone } })).toBe(1);
    });

    it('the own number can be saved again, and changing it frees the one before', async () => {
      const [phone, next] = [testPhone(), testPhone()];
      const [owner, other] = [randomUUID(), randomUUID()];
      expect((await save(owner, { phone })).status).toBe(200);
      expect((await save(owner, { phone })).status).toBe(200);
      expect((await save(owner, { phone: next })).status).toBe(200);
      expect((await save(other, { phone })).status).toBe(200);
    });

    it('confirming by SMS a number another account has is refused: who had it first keeps it', async () => {
      const phone = testPhone();
      const [owner, other] = [randomUUID(), randomUUID()];
      expect((await save(owner, { phone })).status).toBe(200);
      const res = await (await t.as(other, { phone: phone.slice(1) })).post('/users/me/phone/confirm');
      expect([res.status, res.body.code]).toEqual([409, 'phone_in_use']);
      expect(await phoneOf(owner)).toBe(phone);
      expect(await phoneOf(other)).toBeNull();
    });
  });

  describe('phone confirmed by SMS', () => {
    it('is refused while the token has no confirmed phone', async () => {
      expect((await (await t.as(randomUUID())).post('/users/me/phone/confirm')).status).toBe(400);
    });

    it('the phone in the token becomes the account phone, and changing it later drops the confirmation', async () => {
      const userId = randomUUID();
      await (await t.as(userId)).patch('/users/me').send({ phone: '(32) 99000-1111' });

      const confirmed = await (await t.as(userId, { phone: '5532988887777' })).post('/users/me/phone/confirm');
      expect(confirmed.status).toBe(200);
      expect(confirmed.body.phone).toBe('+5532988887777');
      expect(confirmed.body.phoneVerifiedAt).not.toBeNull();

      const same = await (await t.as(userId)).patch('/users/me').send({ phone: '32 98888-7777' });
      expect(same.body.phoneVerifiedAt).not.toBeNull();
      const changed = await (await t.as(userId)).patch('/users/me').send({ phone: '(32) 99000-1111' });
      expect(changed.body.phoneVerifiedAt).toBeNull();
    });
  });
});
