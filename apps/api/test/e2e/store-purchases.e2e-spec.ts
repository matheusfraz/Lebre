import request from 'supertest';
import { AppStoreService } from '../../src/integrations/stores/app-store.service';
import { GooglePlayService } from '../../src/integrations/stores/google-play.service';
import { StorePurchasesService } from '../../src/modules/subscriptions/store-purchases.service';
import { endOfBrasiliaDay } from '../../src/modules/subscriptions/store-access';
import { SubscriptionsService } from '../../src/modules/subscriptions/subscriptions.service';
import { createTestApp, type TestApp } from '../support/app';
import { STATUS, type FakeAppStoreService } from '../support/fake-app-store';
import type { FakeGooglePlayService, FakeGooglePurchase } from '../support/fake-google-play';
import { Fixtures } from '../support/fixtures';

const DAY = 86_400_000;
const OFF = { MONTHLY: false, THIRTY_DAYS: false };

/** The subscription bought in the App Store and in Google Play: the same two options, with the same result. */
describe('Subscription bought in the stores', () => {
  let t: TestApp;
  let fx: Fixtures;
  let apple: FakeAppStoreService;
  let google: FakeGooglePlayService;
  let stores: StorePurchasesService;
  let category: string;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    apple = t.app.get<AppStoreService, FakeAppStoreService>(AppStoreService);
    google = t.app.get<GooglePlayService, FakeGooglePlayService>(GooglePlayService);
    stores = t.app.get(StorePurchasesService);
    category = await fx.category();
  });
  beforeEach(() => {
    apple.down = google.down = google.acknowledgeFails = false;
  });
  afterAll(() => t.close());

  const row = (pro: string) => t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro }, include: { payments: true } });
  const mine = async (pro: string) => (await (await t.as(pro)).get('/subscriptions/me')).body;
  const working = async (pro: string) => (await (await t.as(pro)).get('/users/me')).body.professional.working as boolean;
  /** Also what the clients see: the SQL of the search follows the same rule. */
  const listed = async (pro: string) => {
    const { name } = await t.prisma.user.findUniqueOrThrow({ where: { id: pro } });
    const found = (await (await t.as(await fx.user())).get(`/professionals/search?q=${encodeURIComponent(name!)}`)).body as {
      id: string;
    }[];
    return found.some((p) => p.id === pro);
  };
  const send = async (pro: string, body: object) => (await t.as(pro)).post('/subscriptions/me/purchases').send(body);
  const sendApple = async (pro: string, p: Parameters<FakeAppStoreService['jws']>[0]) =>
    send(pro, { store: 'APPLE', token: await apple.jws(p) });
  const sendGoogle = (pro: string, p: FakeGooglePurchase) =>
    send(pro, { store: 'GOOGLE', token: p.token, productId: p.product === 'MONTHLY' ? 'lebre_pro_monthly' : 'lebre_pro_30_days' });
  const appleSays = async (type: string, p: Parameters<FakeAppStoreService['jws']>[0], uuid?: string) =>
    request(t.app.getHttpServer())
      .post('/webhooks/apple')
      .send(await apple.notification(type, p, uuid));
  const googleSays = async (content: object, id?: string) =>
    request(t.app.getHttpServer())
      .post('/webhooks/google')
      .set('Authorization', `Bearer ${await google.pushToken()}`)
      .send(google.message(content, id));
  const told = (userId: string, type: string) => t.prisma.notification.count({ where: { userId, data: { path: ['type'], equals: type } } });

  /** A professional whose free period is over. */
  async function pro(): Promise<{ id: string; sub: string }> {
    const id = await fx.professional(category);
    const { id: sub } = await t.prisma.subscription.update({
      where: { professionalId: id },
      data: { trialEndsAt: new Date(Date.now() - DAY) },
    });
    return { id, sub };
  }

  describe('what can be bought', () => {
    it('sells nothing during the free period, except to the review account', async () => {
      const id = await fx.professional(category);
      expect((await mine(id)).store).toMatchObject({ canBuy: OFF, available: { ios: true, android: true }, current: null });
      await t.prisma.user.update({ where: { id }, data: { email: 'revisao@teste.lebre.invalid' } });
      const reviewer = await (await t.as(id, { email: 'revisao@teste.lebre.invalid' })).get('/subscriptions/me');
      expect(reviewer.body.store.buyAgainAt).toBeNull();
      expect(reviewer.body.store.canBuy).toEqual({ MONTHLY: true, THIRTY_DAYS: true });
    });

    it('offers both options once the free period is over, and charges nothing by itself', async () => {
      const { id, sub } = await pro();
      expect(await mine(id)).toMatchObject({
        nextChargeAt: null,
        store: { accountToken: sub, canBuy: { MONTHLY: true, THIRTY_DAYS: true } },
      });
      expect(await working(id)).toBe(false);
    });

    it('sells 30 more days only in the last week, and never beside a month that renews', async () => {
      const { id, sub } = await pro();
      await sendGoogle(id, google.buy('THIRTY_DAYS', sub));
      expect((await mine(id)).store.canBuy).toEqual(OFF);
      const soon = new Date(Date.now() + 5 * DAY);
      await t.prisma.storePurchase.updateMany({ where: { subscriptionId: sub }, data: { expiresAt: soon } });
      await stores.sync(sub);
      expect((await mine(id)).store.canBuy).toEqual({ MONTHLY: false, THIRTY_DAYS: true });
    });
  });

  describe.each(['APPLE', 'GOOGLE'] as const)('%s', (store) => {
    const buy = async (who: { id: string; sub: string }, product: 'MONTHLY' | 'THIRTY_DAYS') =>
      store === 'APPLE' ? sendApple(who.id, apple.buy(product, who.sub)) : sendGoogle(who.id, google.buy(product, who.sub));

    it('monthly: works at once, renews, and is charged on the day the store says', async () => {
      const who = await pro();
      const res = await buy(who, 'MONTHLY');
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ status: 'PREPAID', store: { canBuy: OFF, current: { store, product: 'MONTHLY', renews: true } } });
      expect(new Date(res.body.nextChargeAt).getTime()).toBeGreaterThan(Date.now() + 29 * DAY);
      expect(await working(who.id)).toBe(true);
      expect(await listed(who.id)).toBe(true);
      const { payments } = await row(who.id);
      expect(payments).toMatchObject([{ amountCents: 2500, status: 'CONFIRMED', asaasPaymentId: null }]);
    });

    it('30 days: works until the end of the 30th day, with no next charge', async () => {
      const who = await pro();
      const res = await buy(who, 'THIRTY_DAYS');
      expect(res.body).toMatchObject({
        status: 'PREPAID',
        nextChargeAt: null,
        store: { current: { product: 'THIRTY_DAYS', renews: false } },
      });
      expect(new Date(res.body.accessUntil)).toEqual(endOfBrasiliaDay(new Date(new Date(res.body.accessUntil).getTime() - 1)));
      const left = new Date(res.body.accessUntil).getTime() - Date.now();
      expect(left).toBeGreaterThanOrEqual(30 * DAY - 60_000);
      expect(left).toBeLessThanOrEqual(31 * DAY);
      expect((await row(who.id)).payments).toMatchObject([{ amountCents: 2500, status: 'CONFIRMED' }]);
    });

    it('30 more days start when the first ones end', async () => {
      const who = await pro();
      const first = new Date((await buy(who, 'THIRTY_DAYS')).body.accessUntil).getTime();
      const second = new Date((await buy(who, 'THIRTY_DAYS')).body.accessUntil).getTime();
      expect(second - first).toBe(30 * DAY);
    });

    it('stops at the end of the 30 days without the store saying anything', async () => {
      const who = await pro();
      await buy(who, 'THIRTY_DAYS');
      await t.prisma.storePurchase.updateMany({ where: { subscriptionId: who.sub }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await t.prisma.subscription.update({ where: { id: who.sub }, data: { accessUntil: new Date(Date.now() - 1000) } });
      expect(await working(who.id)).toBe(false);
      expect(await listed(who.id)).toBe(false);
      await stores.refresh();
      expect(await mine(who.id)).toMatchObject({ status: 'CANCELLED', store: { canBuy: { MONTHLY: true, THIRTY_DAYS: true } } });
    });

    it('answers "try again" while the store is down, and nothing is given', async () => {
      const who = await pro();
      apple.down = google.down = true;
      const res = await buy(who, 'MONTHLY');
      expect(res.status).toBe(503);
      expect(res.body.code).toBe('store_unavailable');
      expect(await t.prisma.storePurchase.count({ where: { subscriptionId: who.sub } })).toBe(0);
    });

    it('cannot be cancelled here, only in the store', async () => {
      const who = await pro();
      await buy(who, 'MONTHLY');
      const res = await (await t.as(who.id)).post('/subscriptions/me/cancel');
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('managed_by_store');
    });
  });

  describe('App Store', () => {
    it('the same purchase sent many times counts once', async () => {
      const { id, sub } = await pro();
      const p = apple.buy('THIRTY_DAYS', sub);
      const ends = await Promise.all([1, 2, 3].map(async () => (await sendApple(id, p)).body.accessUntil));
      expect(new Set(ends).size).toBe(1);
      expect((await row(id)).payments).toHaveLength(1);
    });

    it('refuses a purchase of another account, and one changed on the way', async () => {
      const [a, b] = [await pro(), await pro()];
      const p = apple.buy('MONTHLY', a.sub);
      const other = await sendApple(b.id, p);
      expect(other.status).toBe(409);
      expect(other.body.code).toBe('purchase_in_use');

      const [head, payload, signature] = (await apple.jws(p)).split('.');
      const changed = { ...JSON.parse(Buffer.from(payload, 'base64url').toString()), appAccountToken: b.sub };
      const forged = [head, Buffer.from(JSON.stringify(changed)).toString('base64url'), signature].join('.');
      const res = await send(b.id, { store: 'APPLE', token: forged });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('invalid_purchase');
      expect(await working(b.id)).toBe(false);
    });

    it('refuses another product, and one shared by the family', async () => {
      const { id, sub } = await pro();
      const p = apple.buy('MONTHLY', sub);
      for (const more of [{ productId: 'outro' }, { inAppOwnershipType: 'FAMILY_SHARED' }, { bundleId: 'com.outro.app' }]) {
        const res = await send(id, { store: 'APPLE', token: await apple.jws(p, more) });
        expect(res.status).toBe(400);
      }
    });

    it('a notification reaches whose purchase it is, even before the app sends it', async () => {
      const { id, sub } = await pro();
      expect((await appleSays('SUBSCRIBED', apple.buy('MONTHLY', sub))).status).toBe(200);
      expect(await working(id)).toBe(true);
    });

    it('refuses a notification Apple did not sign', async () => {
      const { sub } = await pro();
      const { signedPayload } = await apple.notification('SUBSCRIBED', apple.buy('MONTHLY', sub));
      const res = await request(t.app.getHttpServer())
        .post('/webhooks/apple')
        .send({ signedPayload: `${signedPayload.slice(0, -8)}AAAAAAAA` });
      expect(res.status).toBe(400);
      expect(await t.prisma.storePurchase.count({ where: { subscriptionId: sub } })).toBe(0);
    });

    it('renewal, cancellation in the iPhone settings, and the end', async () => {
      const { id, sub } = await pro();
      const p = apple.buy('MONTHLY', sub);
      await sendApple(id, p);
      apple.renew(p);
      await appleSays('DID_RENEW', p);
      expect((await row(id)).payments).toHaveLength(2);

      p.renews = false;
      await appleSays('DID_CHANGE_RENEWAL_STATUS', p);
      expect(await mine(id)).toMatchObject({ status: 'PREPAID', nextChargeAt: null, store: { current: { renews: false } } });
      expect(await working(id)).toBe(true);

      p.expiresDate = Date.now() - 1000;
      p.status = STATUS.EXPIRED;
      await appleSays('EXPIRED', p);
      expect((await row(id)).status).toBe('CANCELLED');
      expect(await working(id)).toBe(false);
    });

    it('a renewal that fails keeps the grace days and warns once', async () => {
      const { id, sub } = await pro();
      const p = apple.buy('MONTHLY', sub);
      await sendApple(id, p);
      p.expiresDate = Date.now() - 1000;
      p.status = STATUS.BILLING_RETRY;
      await appleSays('DID_FAIL_TO_RENEW', p);
      await stores.refresh(true);
      expect((await row(id)).status).toBe('OVERDUE');
      expect(await working(id)).toBe(true);
      expect((await mine(id)).store.canBuy).toEqual(OFF);
      expect(await told(id, 'subscription.payment_failed')).toBe(1);

      await t.prisma.storePurchase.updateMany({ where: { subscriptionId: sub }, data: { overdueSince: new Date(Date.now() - 6 * DAY) } });
      await stores.sync(sub);
      expect(await working(id)).toBe(false);
      apple.renew(p);
      await appleSays('DID_RENEW.BILLING_RECOVERY', p);
      expect(await working(id)).toBe(true);
    });

    it('a refund ends it at once', async () => {
      const { id, sub } = await pro();
      const p = apple.buy('THIRTY_DAYS', sub);
      await sendApple(id, p);
      p.revocationDate = Date.now();
      await appleSays('REFUND', p);
      expect(await working(id)).toBe(false);
      expect(await row(id)).toMatchObject({ status: 'CANCELLED', accessUntil: null, payments: [{ status: 'REFUNDED' }] });
    });

    it('a notification that failed is tried again; repeated, it does nothing', async () => {
      const { id, sub } = await pro();
      const p = apple.buy('MONTHLY', sub);
      const uuid = '11111111-2222-4333-8444-555555555555';
      apple.down = true;
      expect((await appleSays('SUBSCRIBED', p, uuid)).status).toBe(200);
      expect(await working(id)).toBe(false);
      apple.down = false;
      await t.prisma.webhookEvent.update({ where: { id: `apple:${uuid}` }, data: { receivedAt: new Date(Date.now() - 60_000) } });
      await stores.processPending();
      expect(await working(id)).toBe(true);
      await appleSays('SUBSCRIBED', p, uuid);
      expect(await t.prisma.webhookEvent.findUniqueOrThrow({ where: { id: `apple:${uuid}` } })).toMatchObject({
        status: 'DONE',
        attempts: 1,
      });
    });

    it('a renewal whose notification never came is found by the hourly check', async () => {
      const { id, sub } = await pro();
      const p = apple.buy('MONTHLY', sub);
      await sendApple(id, p);
      await t.prisma.storePurchase.updateMany({ where: { subscriptionId: sub }, data: { expiresAt: new Date(Date.now() - 1000) } });
      apple.renew(p);
      await stores.refresh();
      expect(new Date((await mine(id)).nextChargeAt).getTime()).toBeGreaterThan(Date.now() + 29 * DAY);
    });

    it('a test purchase during the free period, given back, leaves the free period as it was', async () => {
      const id = await fx.professional(category);
      const { id: sub } = await row(id);
      const p = apple.buy('MONTHLY', sub, { environment: 'Sandbox' });
      expect((await sendApple(id, p)).body).toMatchObject({ status: 'PREPAID', store: { current: { test: true } } });
      p.revocationDate = Date.now();
      p.status = STATUS.REVOKED;
      await appleSays('REFUND', p);
      expect((await row(id)).status).toBe('TRIAL');
      expect(await working(id)).toBe(true);
    });
  });

  describe('Google Play', () => {
    it('a Pix not paid yet gives nothing; paid, it works, warns, and the 30 days count from then', async () => {
      const { id, sub } = await pro();
      const p = google.buy('THIRTY_DAYS', sub, { state: 'PENDING', paidAt: null });
      expect((await sendGoogle(id, p)).body.store).toMatchObject({ pending: true, canBuy: OFF, current: null });
      expect(await working(id)).toBe(false);
      expect((await row(id)).payments).toHaveLength(0);
      expect(p.acknowledged).toBe(false);

      Object.assign(p, { state: 'PURCHASED', paidAt: Date.now() });
      await googleSays({
        oneTimeProductNotification: { version: '1.0', notificationType: 1, purchaseToken: p.token, sku: 'lebre_pro_30_days' },
      });
      expect(await working(id)).toBe(true);
      expect((await mine(id)).store.pending).toBe(false);
      expect(await told(id, 'subscription.payment_received')).toBe(1);
      expect(p.acknowledged).toBe(true);
    });

    it('a Pix left unpaid goes away and both options come back', async () => {
      const { id, sub } = await pro();
      const p = google.buy('THIRTY_DAYS', sub, { state: 'PENDING', paidAt: null });
      await sendGoogle(id, p);
      p.state = 'CANCELLED';
      await stores.refresh();
      expect((await mine(id)).store).toMatchObject({ pending: false, canBuy: { MONTHLY: true, THIRTY_DAYS: true } });
    });

    it('tells Google again later when the acknowledgement failed', async () => {
      const { id, sub } = await pro();
      const p = google.buy('MONTHLY', sub);
      google.acknowledgeFails = true;
      expect((await sendGoogle(id, p)).status).toBe(201);
      expect(await working(id)).toBe(true);
      expect(p.acknowledged).toBe(false);
      google.acknowledgeFails = false;
      await stores.refresh();
      expect(p.acknowledged).toBe(true);
    });

    it('refuses a notification that is not from our Pub/Sub', async () => {
      const { sub } = await pro();
      const body = google.message({ subscriptionNotification: { notificationType: 4, purchaseToken: google.buy('MONTHLY', sub).token } });
      const post = (authorization?: string) => {
        const req = request(t.app.getHttpServer()).post('/webhooks/google');
        return (authorization ? req.set('Authorization', authorization) : req).send(body);
      };
      expect((await post()).status).toBe(401);
      expect((await post(`Bearer ${await google.pushToken({ email: 'outro@x.com' })}`)).status).toBe(401);
      expect((await post(`Bearer ${await google.pushToken({ aud: 'https://outro.com' })}`)).status).toBe(401);
      expect(await t.prisma.storePurchase.count({ where: { subscriptionId: sub } })).toBe(0);
    });

    it('30 days given back end at once and do not come back', async () => {
      const { id, sub } = await pro();
      const p = google.buy('THIRTY_DAYS', sub);
      await sendGoogle(id, p);
      await googleSays({ voidedPurchaseNotification: { purchaseToken: p.token, orderId: p.orderId, productType: 2, refundType: 1 } });
      expect(await working(id)).toBe(false);
      expect((await row(id)).payments).toMatchObject([{ status: 'REFUNDED' }]);
      await sendGoogle(id, p);
      expect(await working(id)).toBe(false);
    });

    it('subscribed again in the Play Store before the end: the new purchase takes the place of the last', async () => {
      const { id, sub } = await pro();
      const first = google.buy('MONTHLY', sub);
      await sendGoogle(id, first);
      const again = google.buy('MONTHLY', undefined, { replaces: first.token });
      await googleSays({ subscriptionNotification: { notificationType: 4, purchaseToken: again.token } });
      const purchases = await t.prisma.storePurchase.findMany({ where: { subscriptionId: sub }, orderBy: { createdAt: 'asc' } });
      expect(purchases.map((p) => [p.status, p.renews])).toEqual([
        ['ENDED', false],
        ['PAID', true],
      ]);
      expect(await working(id)).toBe(true);
    });

    it('refuses a token Google does not know, and another product', async () => {
      const { id, sub } = await pro();
      expect((await send(id, { store: 'GOOGLE', token: 'nao-existe-mesmo', productId: 'lebre_pro_monthly' })).status).toBe(400);
      expect((await send(id, { store: 'GOOGLE', token: google.buy('MONTHLY', sub).token, productId: 'outro' })).status).toBe(400);
      expect((await send(id, { store: 'GOOGLE', token: google.buy('MONTHLY', sub).token, productId: 'lebre_pro_30_days' })).status).toBe(
        400,
      );
    });

    it('deleting the account stops the renewal; the same purchase can then follow the person to a new account', async () => {
      const { id, sub } = await pro();
      const p = google.buy('MONTHLY', sub);
      await sendGoogle(id, p);
      expect((await (await t.as(id)).delete('/users/me')).status).toBeLessThan(300);
      expect(google.cancelled).toContain(p.token);
      await googleSays({ subscriptionNotification: { notificationType: 3, purchaseToken: p.token } });
      expect((await row(id)).status).toBe('CANCELLED');

      const back = await pro();
      expect((await sendGoogle(back.id, p)).status).toBe(201);
      expect(await working(back.id)).toBe(true);
    });
  });

  it('warns 3 days before the 30 days end, not before a renewal', async () => {
    const [once, monthly] = [await pro(), await pro()];
    await sendGoogle(once.id, google.buy('THIRTY_DAYS', once.sub));
    await sendGoogle(monthly.id, google.buy('MONTHLY', monthly.sub));
    const end = endOfBrasiliaDay(new Date(Date.now() + 3 * DAY));
    await t.prisma.subscription.updateMany({ where: { id: { in: [once.sub, monthly.sub] } }, data: { accessUntil: end } });
    await t.app.get(SubscriptionsService).processAccessEndWarnings();
    expect(await told(once.id, 'subscription.access_ending')).toBe(1);
    expect(await told(monthly.id, 'subscription.access_ending')).toBe(0);
  });
});
