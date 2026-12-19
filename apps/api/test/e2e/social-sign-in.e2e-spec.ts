import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppleAuthService } from '../../src/integrations/apple/apple-auth.service';
import { SupabaseAuthAdminService } from '../../src/integrations/supabase/supabase-auth-admin.service';
import { createTestApp, type TestApp } from '../support/app';
import type { FakeAppleAuthService } from '../support/fake-apple';
import type { FakeAuthAdminService } from '../support/fake-auth-admin';

const REVIEW_EMAIL = 'revisao@teste.lebre.invalid';
const REVIEW_PIN = '246810';

/**
 * Google and Apple sign in through Supabase in the app; the API keeps Google's name, Apple's name and the
 * Apple token that the account deletion revokes. The App Store review account signs in with a fixed PIN.
 */
describe('Sign in with Google and Apple, and the review account', () => {
  let t: TestApp;
  let apple: FakeAppleAuthService;
  let authAdmin: FakeAuthAdminService;

  beforeAll(async () => {
    t = await createTestApp();
    apple = t.app.get<AppleAuthService, FakeAppleAuthService>(AppleAuthService);
    authAdmin = t.app.get<SupabaseAuthAdminService, FakeAuthAdminService>(SupabaseAuthAdminService);
  });

  afterAll(() => t.close());

  const raw = (userId: string) =>
    t.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true, appleRefreshToken: true } });

  it('Google: a new account starts with the name and e-mail from the token, and still goes through the sign-up steps', async () => {
    const id = randomUUID();
    const google = await t.as(id, { email: 'Ana.Souza@Gmail.com', user_metadata: { full_name: '  Ana   Souza ', email_verified: true } });
    const me = await google.get('/users/me');
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ name: 'Ana Souza', email: 'ana.souza@gmail.com', onboarded: false });

    // The name is taken only when the account is created: a later sign-in does not overwrite what the person typed.
    await t.prisma.user.update({ where: { id }, data: { name: 'Ana S.' } });
    await (await t.as(id, { email: 'ana.souza@gmail.com', user_metadata: { full_name: 'Ana Souza' } })).get('/users/me');
    expect((await raw(id)).name).toBe('Ana S.');
  });

  it('e-mail code: no name in the token, so the account starts without one', async () => {
    const id = randomUUID();
    expect((await (await t.as(id, { email: 'sem.nome@example.com', user_metadata: {} })).get('/users/me')).body.name).toBeNull();
  });

  it('Apple: keeps the token encrypted and the name from the first sign-in, never sends the token back', async () => {
    const id = randomUUID();
    const user = await t.as(id, { email: 'xyz@privaterelay.appleid.com' });
    const res = await user.post('/auth/apple').send({ authorizationCode: 'code-1', givenName: ' Bruno ', familyName: 'Lima' });
    expect(res.status).toBe(204);

    const row = await raw(id);
    expect(row.name).toBe('Bruno Lima');
    expect(row.appleRefreshToken).toMatch(/^k1\./);
    expect(row.appleRefreshToken).not.toContain('refresh-for-code-1');

    const me = await user.get('/users/me');
    expect(me.body).not.toHaveProperty('appleRefreshToken');
    expect(JSON.stringify(me.body)).not.toContain('refresh-for');

    // Later Apple sign-ins carry no name: the saved one stays, and the token is the newest.
    await user.post('/auth/apple').send({ authorizationCode: 'code-2' });
    const again = await raw(id);
    expect(again.name).toBe('Bruno Lima');
    expect(again.appleRefreshToken).not.toBe(row.appleRefreshToken);

    // A code Apple refuses keeps the previous token.
    await user.post('/auth/apple').send({ authorizationCode: 'refused' });
    expect((await raw(id)).appleRefreshToken).toBe(again.appleRefreshToken);
  });

  it('Apple: needs a signed-in user and a code', async () => {
    expect((await request(t.app.getHttpServer()).post('/auth/apple').send({ authorizationCode: 'x' })).status).toBe(401);
    expect((await (await t.as(randomUUID())).post('/auth/apple').send({})).status).toBe(400);
  });

  it('deleting an Apple account revokes the token at Apple and erases it', async () => {
    const id = randomUUID();
    const user = await t.as(id, { email: 'del@privaterelay.appleid.com' });
    await user.post('/auth/apple').send({ authorizationCode: 'code-del' });

    expect((await user.delete('/users/me')).status).toBe(204);
    expect(apple.revoked).toContain('refresh-for-code-del');
    expect((await raw(id)).appleRefreshToken).toBeNull();
  });

  it('Apple down at deletion: the account is deleted anyway', async () => {
    const id = randomUUID();
    const user = await t.as(id, { email: 'down@privaterelay.appleid.com' });
    await user.post('/auth/apple').send({ authorizationCode: 'code-down' });
    apple.failNextRevoke = true;

    expect((await user.delete('/users/me')).status).toBe(204);
    const row = await t.prisma.user.findUniqueOrThrow({ where: { id } });
    expect(row.deletedAt).not.toBeNull();
    expect(authAdmin.deleted).toContain(id);
  });

  it('a Google or e-mail account deletes without calling Apple', async () => {
    const before = apple.revoked.length;
    const id = randomUUID();
    const user = await t.as(id, { email: 'g@gmail.com', user_metadata: { full_name: 'Gil' } });
    await user.get('/users/me');
    expect((await user.delete('/users/me')).status).toBe(204);
    expect(apple.revoked.length).toBe(before);
  });

  describe('App Store review account', () => {
    const signIn = (email: string, code: string) => request(t.app.getHttpServer()).post('/auth/review-sign-in').send({ email, code });

    it('the review e-mail with the PIN gets a one-time sign-in, without any e-mail being sent', async () => {
      const res = await signIn(' Revisao@Teste.Lebre.Invalid ', REVIEW_PIN);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ tokenHash: `hash-for-${REVIEW_EMAIL}` });
      expect(authAdmin.magicLinks).toContain(REVIEW_EMAIL);
    });

    it('any other e-mail, even with the PIN, gets the same refusal as a wrong PIN', async () => {
      const other = await signIn('alguem@example.com', REVIEW_PIN);
      const wrong = await signIn(REVIEW_EMAIL, '111111');
      expect(other.status).toBe(401);
      expect(wrong.status).toBe(401);
      expect(other.body.message).toBe(wrong.body.message);
      expect((await signIn(REVIEW_EMAIL, 'abc')).status).toBe(400);
    });

    it('after 10 wrong PINs in the hour, even the right one is refused', async () => {
      // One wrong PIN was already used above.
      for (let i = 0; i < 9; i++) expect((await signIn(REVIEW_EMAIL, '000000')).status).toBe(401);
      const links = authAdmin.magicLinks.length;
      expect((await signIn(REVIEW_EMAIL, REVIEW_PIN)).status).toBe(401);
      expect(authAdmin.magicLinks.length).toBe(links);
    });
  });
});
