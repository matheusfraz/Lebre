import request from 'supertest';
import { AsaasService } from '../../src/integrations/asaas/asaas.service';
import { fromAsaasDate, startOfBrasiliaDay, toAsaasDate } from '../../src/integrations/asaas/asaas-dates';
import { FREE_PERIOD_END } from '../../src/modules/subscriptions/free-trial';
import { PixService } from '../../src/modules/subscriptions/pix.service';
import { SubscriptionsService } from '../../src/modules/subscriptions/subscriptions.service';
import { createTestApp, type TestApp } from '../support/app';
import { DECLINED_CARDS, type FakeAsaasService } from '../support/fake-asaas';
import { CITIES, Fixtures, testPhone } from '../support/fixtures';

const DAY = 86_400_000;
/** Asaas date of today plus some days. */
const date = (days = 0) => toAsaasDate(new Date(Date.now() + days * DAY));

function cpf(base: string): string {
  const digits = base.split('').map(Number);
  for (const length of [9, 10]) {
    const rest = (digits.slice(0, length).reduce((acc, d, i) => acc + d * (length + 1 - i), 0) * 10) % 11;
    digits.push(rest === 10 ? 0 : rest);
  }
  return digits.join('');
}

const card = (overrides: Record<string, unknown> = {}) => ({
  number: '5263837253278275',
  expiryMonth: 12,
  expiryYear: 2030,
  ccv: '318',
  holderName: 'MARIA A SOUZA',
  ...overrides,
});

/**
 * The subscription paid by Pix, a new code each month. Money is involved: only Asaas's confirmation gives access,
 * nobody pays the same month twice, and a paused professional piles up no debt.
 */
describe('Subscription by Pix', () => {
  let t: TestApp;
  let fx: Fixtures;
  let asaas: FakeAsaasService;
  let pix: PixService;
  let cpfSeq = 200_000_000;
  let eventSeq = 0;
  const nextCpf = () => cpf(String(++cpfSeq));

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    asaas = t.app.get<AsaasService, FakeAsaasService>(AsaasService);
    pix = t.app.get(PixService);
  });
  afterAll(() => t.close());

  /** A verified professional; `trialEndsAt` in the past means no free time left. */
  async function professional(trialEndsAt = FREE_PERIOD_END): Promise<string> {
    const id = await fx.professional(await fx.category());
    await t.prisma.user.update({ where: { id }, data: { email: `pix-${id.slice(0, 8)}@example.com`, phone: testPhone() } });
    const address = await fx.address(id, 'Rua das Flores, 120');
    await t.prisma.address.update({ where: { id: address }, data: { zipCode: '36700-000', isDefault: true } });
    await t.prisma.subscription.update({ where: { professionalId: id }, data: { trialEndsAt } });
    return id;
  }

  const row = (pro: string) => t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } });
  const setRow = (pro: string, data: Record<string, unknown>) => t.prisma.subscription.update({ where: { professionalId: pro }, data });
  const choose = async (pro: string, body: Record<string, unknown> = { cpf: nextCpf() }) =>
    (await t.as(pro)).post('/subscriptions/me/pix').send(body);
  const code = async (pro: string) => (await t.as(pro)).get('/subscriptions/me/pix');
  const me = async (pro: string) => (await (await t.as(pro)).get('/users/me')).body.professional;
  const live = async (pro: string) => {
    const { id } = await row(pro);
    return asaas.subscriptions.filter((s) => s.externalReference === id && !s.deleted);
  };
  const chargesOf = (asaasId: string | null) => asaas.payments.filter((p) => p.subscription === asaasId && !p.deleted);
  const news = (pro: string) => t.prisma.notification.findMany({ where: { userId: pro }, orderBy: { createdAt: 'asc' } });
  const types = async (pro: string) => (await news(pro)).map((n) => (n.data as { type: string }).type);

  async function listed(pro: string): Promise<boolean> {
    const { categoryId } = await t.prisma.professionalCategory.findFirstOrThrow({ where: { professionalId: pro } });
    const res = await (await t.as(await fx.user('Cliente'))).get('/professionals').query({ categoryId, cityId: CITIES.Leopoldina.id });
    return (res.body as { id: string }[]).some((p) => p.id === pro);
  }

  type Charge = (typeof asaas.payments)[number];
  /** The webhook Asaas sends about a charge; `id` repeats an event. */
  const webhook = (event: string, charge: Charge, extra: Record<string, unknown> = {}, id = `evt_pix_${++eventSeq}`) =>
    request(t.app.getHttpServer())
      .post('/webhooks/asaas')
      .set('asaas-access-token', 'test-webhook-token')
      .send({ id, event, payment: { ...charge, ...extra } });
  /** The person pays: Asaas marks the charge and sends the webhook. */
  async function pay(charge: Charge, on = date()) {
    Object.assign(charge, { status: 'RECEIVED', paymentDate: on });
    expect((await webhook('PAYMENT_RECEIVED', charge)).status).toBe(200);
  }
  /** The due date moves to `days` from today, here and in Asaas. */
  async function dueIn(pro: string, days: number) {
    const s = await row(pro);
    const [charge] = chargesOf(s.asaasSubscriptionId);
    charge.dueDate = date(days);
    await t.prisma.payment.updateMany({ where: { asaasPaymentId: charge.id }, data: { dueDate: fromAsaasDate(date(days)) } });
    await setRow(pro, { nextChargeAt: fromAsaasDate(date(days)) });
    return charge;
  }

  describe('choosing Pix', () => {
    it('in the free period: nothing to pay now, first charge on 01/04/2027, and no code yet', async () => {
      const pro = await professional();
      const proCpf = nextCpf();
      const res = await choose(pro, { cpf: proCpf });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        status: 'TRIAL',
        billingMethod: 'PIX',
        card: null,
        cpfOnFile: true,
        methods: ['CARD', 'PIX'],
        nextChargeAt: '2027-04-01T15:00:00.000Z',
        pix: { dueDate: '2027-04-01T15:00:00.000Z', opensAt: '2027-03-27T15:00:00.000Z', open: false, overdue: false },
      });
      const { id } = await row(pro);
      expect(asaas.pixRequests.filter((r) => r.externalReference === id)).toMatchObject([{ value: 25, nextDueDate: '2027-04-01' }]);
      expect(asaas.customers.find((c) => c.externalReference === pro)).toMatchObject({ cpfCnpj: proCpf });
      expect((await me(pro)).cardRequiredBy).toBeNull();

      const notYet = await code(pro);
      expect(notYet.status).toBe(200);
      expect(notYet.body).toMatchObject({ code: null, due: { opensAt: '2027-03-27T15:00:00.000Z' } });
    });

    it('needs a valid CPF, refuses one from another account, and is for professionals only', async () => {
      const pro = await professional();
      expect((await choose(pro, {})).body.code).toBe('cpf_required');
      expect((await choose(pro, { cpf: '12345678900' })).body.code).toBe('invalid_cpf');
      const shared = nextCpf();
      expect((await choose(pro, { cpf: shared })).status).toBe(201);
      expect((await choose(await professional(), { cpf: shared })).body.code).toBe('cpf_in_use');
      expect((await choose(await fx.user('Cliente'))).status).toBe(403);
    });

    it('a double tap or a second request creates one subscription only', async () => {
      const pro = await professional();
      const body = { cpf: nextCpf() };
      asaas.delayMs = 300;
      try {
        const agent = await t.as(pro);
        const both = await Promise.all([agent.post('/subscriptions/me/pix').send(body), agent.post('/subscriptions/me/pix').send(body)]);
        expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
      } finally {
        asaas.delayMs = 0;
      }
      expect((await choose(pro, {})).body.code).toBe('already_active');
      expect(await live(pro)).toHaveLength(1);
    });

    it('a lost answer: the next try uses what Asaas created', async () => {
      const pro = await professional();
      asaas.loseNext = 'after';
      const lost = await choose(pro);
      expect([lost.status, lost.body.code]).toEqual([503, 'billing_unavailable']);
      expect((await choose(pro, {})).body.code).toBe('activation_in_progress');
      await setRow(pro, { activationStartedAt: new Date(Date.now() - 3 * 60_000) });
      expect((await choose(pro, {})).status).toBe(201);
      expect(await live(pro)).toHaveLength(1);
    });

    it('a card registration whose answer was lost is ended when Pix is chosen after it', async () => {
      const pro = await professional();
      asaas.loseNext = 'after';
      await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }));
      await setRow(pro, { activationStartedAt: new Date(Date.now() - 3 * 60_000) });
      expect((await choose(pro, {})).body).toMatchObject({ billingMethod: 'PIX', card: null });
      expect(await live(pro)).toMatchObject([{ billingType: 'PIX' }]);
    });
  });

  describe('paying', () => {
    it('the code comes out 5 days before, and the payment moves the charge to the next month', async () => {
      const pro = await professional();
      await choose(pro);
      await setRow(pro, { trialEndsAt: new Date(Date.now() + 5 * DAY) });
      const charge = await dueIn(pro, 5);
      const res = await code(pro);
      expect(res.body.code).toEqual({ amountCents: 2500, payload: `00020101-${charge.id}`, qrCodeBase64: 'aW1hZ2U=' });
      expect((await me(pro)).pixDue).toMatchObject({ overdue: false });

      await pay(charge);
      const after = (await (await t.as(pro)).get('/subscriptions/me')).body;
      expect(after).toMatchObject({ status: 'ACTIVE', pix: { open: false, overdue: false } });
      expect(new Date(after.nextChargeAt).getTime()).toBeGreaterThan(Date.now() + 30 * DAY);
      expect((await me(pro)).pixDue).toBeNull();
      expect((await code(pro)).body.code).toBeNull();
      expect(await types(pro)).toEqual(['subscription.payment_received']);
    });

    it('with no free time left, only the confirmed payment gives access', async () => {
      const pro = await professional(new Date(Date.now() - 20 * DAY));
      const res = await choose(pro);
      expect(res.body).toMatchObject({ status: 'AWAITING_PAYMENT', pix: { open: true, overdue: false } });
      expect((await me(pro)).working).toBe(false);
      expect(await listed(pro)).toBe(false);
      const { body } = await code(pro);
      expect(body.code.payload).toBeTruthy();

      const [charge] = chargesOf((await row(pro)).asaasSubscriptionId);
      expect(charge.dueDate).toBe(date());
      // Neither the charge being created nor going overdue gives grace days.
      await webhook('PAYMENT_CREATED', charge);
      await webhook('PAYMENT_OVERDUE', charge);
      expect((await row(pro)).status).toBe('AWAITING_PAYMENT');
      expect((await me(pro)).working).toBe(false);

      await pay(charge);
      expect((await row(pro)).status).toBe('ACTIVE');
      expect((await me(pro)).working).toBe(true);
      expect(await listed(pro)).toBe(true);
    });

    it('the same event twice, or late ones, change nothing', async () => {
      const pro = await professional(new Date(Date.now() - 20 * DAY));
      await choose(pro);
      const [charge] = chargesOf((await row(pro)).asaasSubscriptionId);
      const paid = { status: 'RECEIVED', paymentDate: date() };
      await webhook('PAYMENT_RECEIVED', charge, paid, 'evt_pix_same');
      const before = await row(pro);
      await webhook('PAYMENT_RECEIVED', charge, paid, 'evt_pix_same');
      await webhook('PAYMENT_RECEIVED', charge, paid);
      await webhook('PAYMENT_OVERDUE', charge);
      await webhook('PAYMENT_CREATED', charge);
      const after = await row(pro);
      expect([after.status, after.nextChargeAt]).toEqual(['ACTIVE', before.nextChargeAt]);
      expect(await types(pro)).toEqual(['subscription.payment_received']);
    });

    it('a payment whose webhook never came is found when the code screen is opened', async () => {
      const pro = await professional(new Date(Date.now() - 20 * DAY));
      await choose(pro);
      const [charge] = chargesOf((await row(pro)).asaasSubscriptionId);
      Object.assign(charge, { status: 'RECEIVED', paymentDate: date() });
      expect((await code(pro)).body.code).toBeNull();
      expect((await me(pro)).working).toBe(true);
    });

    it('is only for who chose Pix', async () => {
      expect((await code(await professional())).body.code).toBe('pix_not_chosen');
    });
  });

  describe('late payment', () => {
    /** Free period just over and the first Pix due `days` ago, as Asaas reports it. */
    async function latePro(days: number) {
      const pro = await professional();
      await choose(pro);
      await setRow(pro, { trialEndsAt: new Date(Date.now() - days * DAY) });
      const charge = await dueIn(pro, -days);
      charge.status = 'OVERDUE';
      await webhook('PAYMENT_OVERDUE', charge);
      return { pro, charge };
    }

    it('keeps working within the grace days and can still pay the same code', async () => {
      const { pro, charge } = await latePro(2);
      expect((await row(pro)).status).toBe('OVERDUE');
      expect(await me(pro)).toMatchObject({ working: true, pixDue: { overdue: true } });
      const [warning] = await news(pro);
      expect(warning.title).toBe('Seu Pix da assinatura venceu');
      expect((await code(pro)).body.code.payload).toBe(`00020101-${charge.id}`);
      // Next month's charge already out does not hide the late one.
      await webhook('PAYMENT_CREATED', asaas.charge(charge.subscription, date(28)));
      expect((await me(pro)).pixDue).toMatchObject({ overdue: true });
      await pay(charge);
      expect((await row(pro)).status).toBe('ACTIVE');
    });

    it('after the grace days: paused, the charge is removed, and no debt piles up', async () => {
      const { pro, charge } = await latePro(7);
      expect((await me(pro)).working).toBe(false);
      await pix.processLate();
      expect(await row(pro)).toMatchObject({ status: 'CANCELLED', asaasSubscriptionId: null, billingMethod: null, accessUntil: null });
      expect(await live(pro)).toHaveLength(0);

      // Back: one month only, due today, and working once it is paid.
      await choose(pro, {});
      const charges = chargesOf((await row(pro)).asaasSubscriptionId);
      expect(charges).toHaveLength(1);
      expect(charges[0]).toMatchObject({ value: 25, dueDate: date() });
      expect(charges[0].id).not.toBe(charge.id);
      expect((await me(pro)).working).toBe(false);
      await webhook('PAYMENT_CREATED', charges[0]);
      expect((await me(pro)).working).toBe(false);
      await pay(charges[0]);
      expect((await me(pro)).working).toBe(true);
    });

    it('opening the code while paused gives a charge due today in place of the late one', async () => {
      const { pro, charge } = await latePro(7);
      const res = await code(pro);
      expect(res.body.due.overdue).toBe(false);
      expect(res.body.code.payload).not.toBe(`00020101-${charge.id}`);
      expect(await live(pro)).toHaveLength(1);
      expect((await row(pro)).status).toBe('AWAITING_PAYMENT');
    });

    it('the daily check keeps who paid, even with the webhook lost, and who is still in the grace days', async () => {
      const paid = await latePro(7);
      Object.assign(paid.charge, { status: 'RECEIVED', paymentDate: date(-1) });
      const inGrace = await latePro(3);
      await pix.processLate();
      expect((await row(paid.pro)).status).toBe('ACTIVE');
      expect((await row(inGrace.pro)).status).toBe('OVERDUE');
      expect(await live(inGrace.pro)).toHaveLength(1);
    });

    it('money that arrives just as the charge is being closed still gives the month', async () => {
      const { pro, charge } = await latePro(7);
      await pix.processLate();
      await webhook('PAYMENT_DELETED', charge);
      await pay(charge);
      const s = await row(pro);
      expect(s.status).toBe('CANCELLED');
      expect(s.accessUntil!.getTime()).toBeGreaterThan(Date.now() + 27 * DAY);
      expect((await me(pro)).working).toBe(true);
    });
  });

  describe('changing between card and Pix', () => {
    it('card to Pix with a month paid: nothing to pay until it ends, and one live subscription', async () => {
      const pro = await professional();
      expect((await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }))).status).toBe(201);
      const paidUntil = fromAsaasDate(date(12))!;
      const s = await row(pro);
      const [charge] = chargesOf(s.asaasSubscriptionId);
      charge.dueDate = date(12);
      await setRow(pro, { status: 'ACTIVE', trialEndsAt: new Date(Date.now() - 20 * DAY), nextChargeAt: paidUntil });
      const res = await choose(pro, {});
      expect(res.body).toMatchObject({ status: 'ACTIVE', billingMethod: 'PIX', card: null, nextChargeAt: paidUntil.toISOString() });
      expect(await live(pro)).toMatchObject([{ billingType: 'PIX' }]);
      expect((await me(pro)).working).toBe(true);
      // News about the old card charge no longer matters.
      await webhook('PAYMENT_DELETED', charge);
      await webhook('PAYMENT_OVERDUE', charge);
      expect((await row(pro)).status).toBe('ACTIVE');
    });

    it('on the day the card is charged, the change waits', async () => {
      const pro = await professional();
      await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }));
      await setRow(pro, { status: 'ACTIVE' });
      await dueIn(pro, 0);
      expect((await choose(pro, {})).body.code).toBe('charge_in_progress');
      expect(await live(pro)).toMatchObject([{ billingType: 'CREDIT_CARD' }]);
    });

    it('Pix to card in the free period; a declined card leaves the free period and Pix can be chosen again', async () => {
      const pro = await professional();
      await choose(pro);
      const declined = await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ number: DECLINED_CARDS[0] }));
      expect(declined.body.code).toBe('card_declined');
      expect(await row(pro)).toMatchObject({ status: 'TRIAL', billingMethod: null, asaasSubscriptionId: null });
      expect((await choose(pro, {})).status).toBe(201);
      const ok = await (await t.as(pro)).post('/subscriptions/me/activate').send(card());
      expect(ok.body).toMatchObject({ status: 'TRIAL', billingMethod: 'CARD', pix: null, card: { last4: '8275' } });
      expect(await live(pro)).toMatchObject([{ billingType: 'CREDIT_CARD' }]);
    });

    it('changing while late keeps the same grace days, never new ones', async () => {
      const pro = await professional();
      await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }));
      const since = new Date(Date.now() - 3 * DAY);
      await setRow(pro, { status: 'OVERDUE', overdueSince: since, trialEndsAt: new Date(Date.now() - 40 * DAY) });
      expect((await choose(pro, {})).body).toMatchObject({ status: 'OVERDUE', overdueSince: since.toISOString() });
      const [charge] = chargesOf((await row(pro)).asaasSubscriptionId);
      expect(charge.dueDate).toBe(date());
      await webhook('PAYMENT_OVERDUE', charge);
      expect((await row(pro)).overdueSince).toEqual(since);
    });

    it('a Pix just paid counts before the change to the card', async () => {
      const pro = await professional(new Date(Date.now() - 20 * DAY));
      await choose(pro);
      const [charge] = chargesOf((await row(pro)).asaasSubscriptionId);
      Object.assign(charge, { status: 'RECEIVED', paymentDate: date() });
      const res = await (await t.as(pro)).post('/subscriptions/me/activate').send(card());
      expect(res.body.billingMethod).toBe('CARD');
      expect(new Date(res.body.nextChargeAt).getTime()).toBeGreaterThan(Date.now() + 27 * DAY);
    });
  });

  it('cancelling: free until the last day in the free period, and until the end of the month paid after it', async () => {
    const pro = await professional();
    await choose(pro);
    const agent = await t.as(pro);
    expect((await agent.post('/subscriptions/me/cancel')).body).toMatchObject({ status: 'TRIAL', billingMethod: null, pix: null });
    expect(await live(pro)).toHaveLength(0);

    const paid = await professional(new Date(Date.now() - 20 * DAY));
    await choose(paid);
    await pay(chargesOf((await row(paid)).asaasSubscriptionId)[0]);
    const { nextChargeAt } = await row(paid);
    const res = await (await t.as(paid)).post('/subscriptions/me/cancel');
    expect(res.body).toMatchObject({ status: 'CANCELLED', accessUntil: startOfBrasiliaDay(nextChargeAt!).toISOString() });
    expect((await me(paid)).working).toBe(true);
  });

  it('reminders: code ready, due today and last day; none on other days or once paid', async () => {
    const expected: [number, string | null][] = [
      [6, null],
      [5, 'subscription.pix_ready'],
      [3, null],
      [0, 'subscription.pix_due'],
      [-4, 'subscription.pix_due'],
    ];
    const pros: string[] = [];
    for (const [days] of expected) {
      const pro = await professional();
      await choose(pro);
      await dueIn(pro, days);
      pros.push(pro);
    }
    const paid = await professional();
    await choose(paid);
    await pay(await dueIn(paid, 0));
    await pix.processReminders();
    for (const [i, [, type]] of expected.entries()) expect(await types(pros[i])).toEqual(type ? [type] : []);
    expect(await types(paid)).toEqual(['subscription.payment_received']);
  });

  it('7 days before the end of the free period, who chose Pix hears about the Pix, not a card', async () => {
    const pro = await professional();
    await choose(pro);
    await setRow(pro, { trialEndsAt: new Date(Date.now() + 6.5 * DAY) });
    await t.app.get(SubscriptionsService).processTrialWarnings();
    const [warning] = await news(pro);
    expect(warning.body).toContain('Pix de R$ 25');
    expect(warning.body).not.toContain('cartão');
  });
});
