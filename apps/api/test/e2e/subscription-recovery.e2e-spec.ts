import request from 'supertest';
import { AsaasService } from '../../src/integrations/asaas/asaas.service';
import { fromAsaasDate, startOfBrasiliaDay, toAsaasDate } from '../../src/integrations/asaas/asaas-dates';
import { ChargesService } from '../../src/modules/subscriptions/charges.service';
import { SubscriptionsService } from '../../src/modules/subscriptions/subscriptions.service';
import { ADMIN_CLAIMS, createTestApp, type TestApp } from '../support/app';
import { DECLINED_CARDS, type FakeAsaasService } from '../support/fake-asaas';
import { cpfFrom, Fixtures, testPhone } from '../support/fixtures';

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);
const day = (n: number) => toAsaasDate(inDays(n));
const NEW_CARD = '4111111111111111';

/** What can go wrong between Lebre and Asaas once a card is registered: months that fail, lost notices, lost answers, another card. */
describe('Subscription recovery', () => {
  let t: TestApp;
  let fx: Fixtures;
  let asaas: FakeAsaasService;
  let cpfSeq = 615_000_000;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    asaas = t.app.get<AsaasService, FakeAsaasService>(AsaasService);
  });
  afterAll(() => t.close());

  async function professional(trialEndsAt = startOfBrasiliaDay(inDays(20))): Promise<string> {
    const id = await fx.professional(await fx.category());
    await t.prisma.user.update({ where: { id }, data: { email: `rec-${id.slice(0, 8)}@example.com`, phone: testPhone() } });
    const addressId = await fx.address(id, 'Rua das Flores, 120');
    await t.prisma.address.update({ where: { id: addressId }, data: { zipCode: '36700-000', isDefault: true } });
    await t.prisma.subscription.update({ where: { professionalId: id }, data: { trialEndsAt } });
    return id;
  }
  const activate = async (pro: string, extra: Record<string, unknown> = {}) =>
    (await t.as(pro)).post('/subscriptions/me/activate').send({
      number: '5263837253278275',
      expiryMonth: 12,
      expiryYear: 2030,
      ccv: '318',
      holderName: 'MARIA A SOUZA',
      ...extra,
    });
  const register = async (pro: string) => {
    const res = await activate(pro, { cpf: cpfFrom(++cpfSeq) });
    expect(res.status).toBe(201);
    return res;
  };
  const row = (pro: string) => t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } });
  const live = async (pro: string) => {
    const { id } = await row(pro);
    return asaas.subscriptions.filter((s) => s.externalReference === id && !s.deleted);
  };
  const chargesOf = async (pro: string) => {
    const { asaasSubscriptionId } = await row(pro);
    return asaas.payments.filter((p) => p.subscription === asaasSubscriptionId);
  };
  const working = async (pro: string) => (await (await t.as(pro)).get('/users/me')).body.professional.subscriptionActive;
  const charges = () => t.app.get(ChargesService);
  const twoMinutesLater = (pro: string) =>
    t.prisma.subscription.update({ where: { professionalId: pro }, data: { activationStartedAt: new Date(Date.now() - 3 * 60_000) } });
  let event = 0;
  const webhook = (name: string, payment: object) =>
    request(t.app.getHttpServer())
      .post('/webhooks/asaas')
      .set('asaas-access-token', 'test-webhook-token')
      .send({ id: `evt_recovery_${++event}`, event: name, payment });

  /** Card registered long ago, whose free period is over and whose first month did not go through `daysAgo`. */
  async function late(daysAgo: number) {
    const pro = await professional();
    await register(pro);
    const [first] = await chargesOf(pro);
    Object.assign(first, { status: 'OVERDUE', dueDate: day(-daysAgo) });
    await t.prisma.subscription.update({
      where: { professionalId: pro },
      data: { trialEndsAt: inDays(-daysAgo), nextChargeAt: inDays(-daysAgo) },
    });
    await charges().refresh(await row(pro));
    expect((await row(pro)).status).toBe('OVERDUE');
    return { pro, first };
  }

  describe('a month that failed', () => {
    it('no longer holds back who paid the next one, whatever order the notices come in', async () => {
      const { pro, first } = await late(31);
      expect(await working(pro)).toBe(false);
      const { asaasSubscriptionId } = await row(pro);
      const second = asaas.charge(asaasSubscriptionId!, day(-1));
      second.status = 'CONFIRMED';
      await webhook('PAYMENT_CONFIRMED', second);
      expect(await row(pro)).toMatchObject({ status: 'ACTIVE', overdueSince: null });
      expect(await working(pro)).toBe(true);

      await webhook('PAYMENT_OVERDUE', first);
      expect((await row(pro)).status).toBe('ACTIVE');
    });

    it('a later month that fails counts again, from its own day', async () => {
      const { pro } = await late(62);
      const { asaasSubscriptionId } = await row(pro);
      await webhook('PAYMENT_CONFIRMED', { ...asaas.charge(asaasSubscriptionId!, day(-31)) });
      await webhook('PAYMENT_OVERDUE', { ...asaas.charge(asaasSubscriptionId!, day(-1)) });
      const now = await row(pro);
      expect(now.status).toBe('OVERDUE');
      expect(toAsaasDate(now.overdueSince!)).toBe(day(-1));
      expect(await working(pro)).toBe(true);
    });

    it('a charge the person contested still stops the subscription', async () => {
      const { pro, first } = await late(31);
      const { asaasSubscriptionId } = await row(pro);
      await webhook('PAYMENT_CHARGEBACK_REQUESTED', first);
      await webhook('PAYMENT_CONFIRMED', { ...asaas.charge(asaasSubscriptionId!, day(-1)) });
      expect((await row(pro)).status).toBe('OVERDUE');
    });
  });

  describe('another card', () => {
    it('takes the place of the first: same subscription and days, nothing charged now', async () => {
      const pro = await professional();
      const before = (await register(pro)).body;
      expect((await activate(pro, { number: NEW_CARD })).body.code).toBe('already_active');

      const res = await activate(pro, { number: NEW_CARD, replace: true });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ status: 'TRIAL', card: { last4: '1111' }, nextChargeAt: before.nextChargeAt });
      expect(await live(pro)).toHaveLength(1);
      expect(await chargesOf(pro)).toHaveLength(1);
      expect((await row(pro)).activationStartedAt).toBeNull();
    });

    it('declined: the first one goes on working', async () => {
      const pro = await professional();
      await register(pro);
      const res = await activate(pro, { number: DECLINED_CARDS[0], replace: true });
      expect([res.status, res.body.code]).toEqual([422, 'card_declined']);
      expect(await row(pro)).toMatchObject({ cardLast4: '8275', activationStartedAt: null });
      expect(await live(pro)).toHaveLength(1);
    });

    it('while Asaas is still finishing the last change: asked to wait, not told the card is wrong', async () => {
      const pro = await professional();
      await register(pro);
      asaas.cardUpdateRunning = true;
      const res = await activate(pro, { number: NEW_CARD, replace: true });
      asaas.cardUpdateRunning = false;
      expect([res.status, res.body.code]).toEqual([409, 'card_update_in_progress']);
      expect(await row(pro)).toMatchObject({ cardLast4: '8275', activationStartedAt: null });
    });

    it('no answer from Asaas: a minute job reads which card is there', async () => {
      const pro = await professional();
      await register(pro);
      asaas.loseNext = 'after';
      expect((await activate(pro, { number: NEW_CARD, replace: true })).status).toBe(503);
      expect((await row(pro)).cardLast4).toBe('8275');
      await twoMinutesLater(pro);
      await t.app.get(SubscriptionsService).processLostActivations();
      expect(await row(pro)).toMatchObject({ cardLast4: '1111', activationStartedAt: null, status: 'TRIAL' });
      expect(await live(pro)).toHaveLength(1);
    });

    it('with a month late: charged today on the new card, once, even if asked twice', async () => {
      const { pro } = await late(2);
      const [a, b] = await Promise.all([
        activate(pro, { number: NEW_CARD, replace: true }),
        activate(pro, { number: NEW_CARD, replace: true }),
      ]);
      expect([a.status, b.status].sort()).toEqual([201, 409]);
      expect(await live(pro)).toHaveLength(1);
      expect((await chargesOf(pro)).map((c) => c.dueDate)).toEqual([day(0)]);
      expect((await activate(pro, { number: NEW_CARD, replace: true })).body.code).toBe('charge_in_progress');
      expect(await row(pro)).toMatchObject({ status: 'ACTIVE', cardLast4: '1111' });
    });

    it('with a month late and a declined card: the grace days go on, and another card can be tried', async () => {
      const { pro } = await late(2);
      expect((await activate(pro, { number: DECLINED_CARDS[0], replace: true })).body.code).toBe('card_declined');
      expect(await working(pro)).toBe(true);
      expect((await activate(pro, { number: NEW_CARD })).status).toBe(201);
      expect(await live(pro)).toHaveLength(1);
    });

    it('not while this month is being charged', async () => {
      const { pro } = await late(31);
      const { asaasSubscriptionId } = await row(pro);
      asaas.charge(asaasSubscriptionId!, day(0));
      expect((await activate(pro, { number: NEW_CARD, replace: true })).body.code).toBe('charge_in_progress');
    });
  });

  it('a card charged whose notice was lost: found by asking Asaas, before anyone is paused', async () => {
    const pro = await professional();
    await register(pro);
    const [first] = await chargesOf(pro);
    Object.assign(first, { status: 'CONFIRMED', dueDate: day(-2) });
    await t.prisma.subscription.update({
      where: { professionalId: pro },
      data: { trialEndsAt: inDays(-2), nextChargeAt: fromAsaasDate(day(-2)) },
    });
    await charges().processLateCards();
    const now = await row(pro);
    expect(now.status).toBe('ACTIVE');
    expect(now.nextChargeAt!.getTime()).toBeGreaterThan(Date.now());
  });

  describe('a registration whose answer was lost', () => {
    async function lost() {
      const pro = await professional();
      asaas.loseNext = 'after';
      expect((await activate(pro, { cpf: cpfFrom(++cpfSeq) })).status).toBe(503);
      expect(await live(pro)).toHaveLength(1);
      return pro;
    }

    it('appears by itself in the app two minutes later', async () => {
      const pro = await lost();
      const settle = () => t.app.get(SubscriptionsService).processLostActivations();
      await settle();
      expect((await row(pro)).asaasSubscriptionId).toBeNull();
      await twoMinutesLater(pro);
      await settle();
      const mine = (await (await t.as(pro)).get('/subscriptions/me')).body;
      expect(mine).toMatchObject({ status: 'TRIAL', billingMethod: 'CARD', card: { last4: '8275' } });
      expect(toAsaasDate(new Date(mine.nextChargeAt))).toBe(day(20));
      expect(await live(pro)).toHaveLength(1);
    });

    it('nothing was created: the row is free again', async () => {
      const pro = await professional();
      asaas.loseNext = 'before';
      expect((await activate(pro, { cpf: cpfFrom(++cpfSeq) })).status).toBe(503);
      await twoMinutesLater(pro);
      await t.app.get(SubscriptionsService).processLostActivations();
      expect(await row(pro)).toMatchObject({ activationStartedAt: null, asaasSubscriptionId: null, status: 'TRIAL' });
    });

    it('cancelling, deleting the account or a ban also end it in Asaas', async () => {
      const cancels = await lost();
      expect((await (await t.as(cancels)).post('/subscriptions/me/cancel')).status).toBe(201);
      expect(await live(cancels)).toHaveLength(0);

      const leaves = await lost();
      expect((await (await t.as(leaves)).delete('/users/me')).status).toBe(204);
      expect(await live(leaves)).toHaveLength(0);

      const banned = await lost();
      const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
      const res = await admin.post(`/admin/users/${banned}/sanctions`).send({ kind: 'BAN', reason: 'Golpe em clientes.' });
      expect(res.status).toBe(201);
      expect(await live(banned)).toHaveLength(0);
    });
  });

  it('a plan without a price is neither offered nor accepted', async () => {
    const pro = await professional();
    const agent = await t.as(pro);
    expect((await agent.get('/subscriptions/me')).body.plans).toEqual(['STANDARD']);
    const res = await agent.patch('/subscriptions/me/plan').send({ plan: 'PLUS' });
    expect([res.status, res.body.code]).toEqual([400, 'plan_unavailable']);
    expect((await row(pro)).plan).toBe('STANDARD');
  });

  it('reminders looked at every hour reach each person once a day', async () => {
    const pro = await professional(new Date(Date.now() + 6.5 * DAY));
    const subscriptions = t.app.get(SubscriptionsService);
    await subscriptions.processTrialWarnings();
    await subscriptions.processTrialWarnings();
    expect(await t.prisma.notification.count({ where: { userId: pro } })).toBe(1);
  });
});
