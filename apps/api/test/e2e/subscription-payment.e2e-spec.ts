import request from 'supertest';
import { AsaasService } from '../../src/integrations/asaas/asaas.service';
import { startOfBrasiliaDay, toAsaasDate } from '../../src/integrations/asaas/asaas-dates';
import { FREE_PERIOD_END, trialEndFor } from '../../src/modules/subscriptions/free-trial';
import { SubscriptionsService } from '../../src/modules/subscriptions/subscriptions.service';
import { createTestApp, type TestApp } from '../support/app';
import { DECLINED_CARDS, type FakeAsaasService } from '../support/fake-asaas';
import { CITIES, Fixtures, testPhone } from '../support/fixtures';

/** Sandbox card Asaas approves (Mastercard). */
const GOOD_CARD = '5263837253278275';
const DECLINED_CARD = DECLINED_CARDS[0];

/** A valid CPF (check digits) from 9 digits. */
function cpf(base: string): string {
  const digits = base.split('').map(Number);
  for (const length of [9, 10]) {
    const sum = digits.slice(0, length).reduce((acc, d, i) => acc + d * (length + 1 - i), 0);
    const rest = (sum * 10) % 11;
    digits.push(rest === 10 ? 0 : rest);
  }
  return digits.join('');
}

const card = (overrides: Record<string, unknown> = {}) => ({
  number: GOOD_CARD,
  expiryMonth: 12,
  expiryYear: 2030,
  ccv: '318',
  holderName: 'MARIA A SOUZA',
  ...overrides,
});

/**
 * Card registration for the professional's subscription (Perfil > Assinatura and right after creating the
 * professional profile). Money is involved: nothing may be charged twice, a declined card leaves nothing
 * behind, and the card number is never stored or sent back.
 */
describe('Subscription payment', () => {
  let t: TestApp;
  let fx: Fixtures;
  let asaas: FakeAsaasService;
  let cpfSeq = 100_000_000;
  const nextCpf = () => cpf(String(++cpfSeq));

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    asaas = t.app.get<AsaasService, FakeAsaasService>(AsaasService);
  });

  afterAll(() => t.close());

  /** A professional as the app leaves them after "Continuar como profissional": free period, e-mail, phone and a default address with CEP. */
  async function professional(): Promise<string> {
    const category = await fx.category();
    const id = await fx.professional(category);
    await t.prisma.user.update({ where: { id }, data: { email: `pro-${id.slice(0, 8)}@example.com`, phone: testPhone() } });
    const addressId = await fx.address(id, 'Rua das Flores, 120');
    await t.prisma.address.update({ where: { id: addressId }, data: { zipCode: '36700-000', isDefault: true } });
    await t.prisma.subscription.update({ where: { professionalId: id }, data: { trialEndsAt: FREE_PERIOD_END } });
    return id;
  }

  const requestsFor = async (proId: string) => {
    const { id } = await t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: proId } });
    return asaas.subscriptionRequests.filter((r) => r.externalReference === id);
  };

  const liveAsaasSubscriptions = async (proId: string) => {
    const { id } = await t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: proId } });
    return asaas.subscriptions.filter((s) => s.externalReference === id && !s.deleted);
  };

  describe('free period', () => {
    it('is free until 31/03/2027 in Brasília: the first charge is on 01/04/2027', () => {
      expect(FREE_PERIOD_END.toISOString()).toBe('2027-04-01T03:00:00.000Z');
      expect(trialEndFor(new Date('2026-12-11T12:00:00Z'))).toEqual(FREE_PERIOD_END);
      expect(trialEndFor(new Date('2027-03-31T23:59:00-03:00'))).toEqual(FREE_PERIOD_END);
      // After it, a new professional has no free period.
      const later = new Date('2027-05-10T12:00:00Z');
      expect(trialEndFor(later)).toEqual(later);
    });

    it('a new professional profile is free until the end of the free period', async () => {
      const category = await fx.category();
      const client = await fx.user('Futuro profissional');
      const res = await (await t.as(client)).post('/professionals').send({ cityId: CITIES.Leopoldina.id, categoryIds: [category] });
      expect(res.status).toBe(201);
      const subscription = await t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: client } });
      expect(subscription.trialEndsAt.toISOString()).toBe('2027-04-01T03:00:00.000Z');
      expect(subscription.status).toBe('TRIAL');
    });
  });

  it('shows the price, no card yet, and that the CPF is still needed', async () => {
    const pro = await professional();
    const res = await (await t.as(pro)).get('/subscriptions/me');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'TRIAL',
      plan: 'STANDARD',
      price: 25,
      card: null,
      cpfOnFile: false,
      trialEndsAt: '2027-04-01T03:00:00.000Z',
    });
    expect(res.body).not.toHaveProperty('asaasCustomerId');
    expect(res.body).not.toHaveProperty('asaasSubscriptionId');
  });

  it('registers the card: nothing charged now, first charge on 01/04/2027, only the last digits kept', async () => {
    const pro = await professional();
    const proCpf = nextCpf();
    const res = await (
      await t.as(pro)
    )
      .post('/subscriptions/me/activate')
      .set('X-Forwarded-For', '203.0.113.10')
      .send(card({ cpf: proCpf }));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'TRIAL', card: { brand: 'MASTERCARD', last4: '8275' }, cpfOnFile: true });
    // The first charge, not the subscription's nextDueDate, which Asaas already moves to the month after it.
    expect(res.body.nextChargeAt).toBe('2027-04-01T15:00:00.000Z');
    expect(JSON.stringify(res.body)).not.toContain(GOOD_CARD);

    // What reached Asaas: R$ 25 monthly from 01/04/2027, the card, and the holder data from the profile.
    const [sent] = await requestsFor(pro);
    const { phone } = await t.prisma.user.findUniqueOrThrow({ where: { id: pro } });
    expect(sent).toMatchObject({
      value: 25,
      nextDueDate: '2027-04-01',
      creditCard: { number: GOOD_CARD, expiryMonth: '12', expiryYear: '2030', ccv: '318', holderName: 'MARIA A SOUZA' },
      creditCardHolderInfo: {
        name: 'MARIA A SOUZA',
        cpfCnpj: proCpf,
        postalCode: '36700000',
        addressNumber: '120',
        mobilePhone: phone!.slice(3),
      },
    });
    expect(sent.remoteIp).toEqual(expect.any(String));
    // The Asaas customer is the professional, with their CPF.
    expect(asaas.customers.find((c) => c.externalReference === pro)).toMatchObject({ cpfCnpj: proCpf });

    // The card number is nowhere in the database.
    const row = await t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } });
    expect(row).toMatchObject({ cardLast4: '8275', cardBrand: 'MASTERCARD', status: 'TRIAL', activationStartedAt: null });
    expect(row.asaasSubscriptionId).toMatch(/^sub_/);
    expect(row.nextChargeAt?.toISOString()).toBe('2027-04-01T15:00:00.000Z');
    expect(JSON.stringify(row)).not.toContain(GOOD_CARD);
    // No column holds the security code (checked by value: an id can contain "318" by chance).
    expect(Object.values(row).map(String)).not.toContain('318');

    // The CPF was saved for the verification.
    expect((await (await t.as(pro)).get('/subscriptions/me')).body.cpfOnFile).toBe(true);
  });

  it('a second registration is refused: Asaas never gets a second subscription', async () => {
    const pro = await professional();
    expect((await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }))).status).toBe(201);
    const again = await (await t.as(pro)).post('/subscriptions/me/activate').send(card());
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('already_active');
    expect(await requestsFor(pro)).toHaveLength(1);
  });

  it('a double tap creates a single subscription', async () => {
    const pro = await professional();
    const proCpf = nextCpf();
    await (await t.as(pro)).get('/subscriptions/me');
    asaas.delayMs = 300;
    try {
      const agent = await t.as(pro);
      const [a, b] = await Promise.all([
        agent.post('/subscriptions/me/activate').send(card({ cpf: proCpf })),
        agent.post('/subscriptions/me/activate').send(card({ cpf: proCpf })),
      ]);
      expect([a.status, b.status].sort()).toEqual([201, 409]);
      expect([a.body.code, b.body.code]).toContain('activation_in_progress');
    } finally {
      asaas.delayMs = 0;
    }
    expect(await requestsFor(pro)).toHaveLength(1);
    expect(await liveAsaasSubscriptions(pro)).toHaveLength(1);
  });

  it('a declined card leaves nothing behind and another card can be tried right away', async () => {
    const pro = await professional();
    const proCpf = nextCpf();
    const declined = await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ number: DECLINED_CARD, cpf: proCpf }));
    expect(declined.status).toBe(422);
    expect(declined.body.code).toBe('card_declined');
    expect(JSON.stringify(declined.body)).not.toContain(DECLINED_CARD);
    const row = await t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } });
    expect(row).toMatchObject({ asaasSubscriptionId: null, cardLast4: null, activationStartedAt: null, status: 'TRIAL' });

    const retry = await (await t.as(pro)).post('/subscriptions/me/activate').send(card());
    expect(retry.status).toBe(201);
    expect(await liveAsaasSubscriptions(pro)).toHaveLength(1);
    // The customer made on the first try is reused.
    expect(asaas.customers.filter((c) => c.externalReference === pro)).toHaveLength(1);
  });

  it('any other refusal from Asaas is not called a declined card, and leaves nothing behind', async () => {
    const pro = await professional();
    asaas.rejectNext = { codes: ['invalid_action'], descriptions: ['O cliente informado foi removido.'] };
    const res = await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }));
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('billing_rejected');
    const row = await t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } });
    expect(row).toMatchObject({ asaasSubscriptionId: null, cardLast4: null, activationStartedAt: null });
  });

  it('the next charge follows the payments Asaas reports, in any order', async () => {
    const pro = await professional();
    expect((await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }))).status).toBe(201);
    const sub = await t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } });
    const customer = asaas.customers.find((c) => c.externalReference === pro)!.id;
    let seq = 0;
    const event = (event: string, payment: string, dueDate: string, extra: Record<string, unknown> = {}) =>
      request(t.app.getHttpServer())
        .post('/webhooks/asaas')
        .set('asaas-access-token', 'test-webhook-token')
        .send({
          id: `evt_${pro}_${++seq}`,
          event,
          payment: { id: payment, customer, subscription: sub.asaasSubscriptionId, value: 25, status: 'X', dueDate, ...extra },
        });
    const nextCharge = async () =>
      (await t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } })).nextChargeAt?.toISOString();

    // April paid before May's charge exists: next is a month later.
    expect((await event('PAYMENT_CONFIRMED', `pay_${pro}_1`, '2027-04-01', { confirmedDate: '2027-04-01' })).status).toBe(200);
    expect(await nextCharge()).toBe('2027-05-01T15:00:00.000Z');
    // May's charge is created: it is the next one.
    await event('PAYMENT_CREATED', `pay_${pro}_2`, '2027-05-01');
    expect(await nextCharge()).toBe('2027-05-01T15:00:00.000Z');
    // A late copy of April's creation changes nothing.
    await event('PAYMENT_CREATED', `pay_${pro}_1`, '2027-04-01');
    expect(await nextCharge()).toBe('2027-05-01T15:00:00.000Z');
    // May paid: June.
    await event('PAYMENT_RECEIVED', `pay_${pro}_2`, '2027-05-01', { paymentDate: '2027-05-01' });
    expect(await nextCharge()).toBe('2027-06-01T15:00:00.000Z');
  });

  it('no clear answer from Asaas: no retry meanwhile, and the next try uses what Asaas created instead of a second one', async () => {
    const pro = await professional();
    asaas.loseNext = 'after';
    const lost = await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }));
    expect(lost.status).toBe(503);
    expect(lost.body.code).toBe('billing_unavailable');

    // Retrying right away is held back while the first request could still be running.
    const early = await (await t.as(pro)).post('/subscriptions/me/activate').send(card());
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('activation_in_progress');

    // Two minutes later the retry finds the subscription Asaas did create and does not create another.
    await t.prisma.subscription.update({
      where: { professionalId: pro },
      data: { activationStartedAt: new Date(Date.now() - 3 * 60_000) },
    });
    const retry = await (await t.as(pro)).post('/subscriptions/me/activate').send(card());
    expect(retry.status).toBe(201);
    expect(retry.body.card).toMatchObject({ last4: '8275' });
    expect(retry.body.nextChargeAt).toBe('2027-04-01T15:00:00.000Z'); // from the pending charge Asaas created
    expect(await requestsFor(pro)).toHaveLength(1);
    expect(await liveAsaasSubscriptions(pro)).toHaveLength(1);
  });

  it('no answer before reaching Asaas: the later retry creates the subscription once', async () => {
    const pro = await professional();
    asaas.loseNext = 'before';
    expect((await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }))).status).toBe(503);
    await t.prisma.subscription.update({
      where: { professionalId: pro },
      data: { activationStartedAt: new Date(Date.now() - 3 * 60_000) },
    });
    expect((await (await t.as(pro)).post('/subscriptions/me/activate').send(card())).status).toBe(201);
    expect(await liveAsaasSubscriptions(pro)).toHaveLength(1);
  });

  describe('checked before anything reaches Asaas', () => {
    let pro: string;
    beforeAll(async () => {
      pro = await professional();
    });

    async function refused(body: Record<string, unknown>, status: number, code?: string) {
      const res = await (await t.as(pro)).post('/subscriptions/me/activate').send(body);
      expect(res.status).toBe(status);
      if (code) expect(res.body.code).toBe(code);
      // Error answers name fields, never the typed values.
      expect(JSON.stringify(res.body)).not.toContain(String(body.number ?? GOOD_CARD));
      expect(await requestsFor(pro)).toHaveLength(0);
      return res;
    }

    it('a mistyped card number (check digit)', async () => {
      await refused(card({ number: '5263837253278276', cpf: nextCpf() }), 400);
    });

    it('a card that has expired', async () => {
      await refused(card({ expiryMonth: 1, expiryYear: 2025, cpf: nextCpf() }), 422, 'card_expired');
    });

    it('a card that expires before the first charge (03/2027); 04/2027 is fine', async () => {
      await refused(card({ expiryMonth: 3, expiryYear: 2027, cpf: nextCpf() }), 422, 'card_expires_before_first_charge');
    });

    it('a bad security code', async () => {
      await refused(card({ ccv: '12', cpf: nextCpf() }), 400);
    });

    it('no CPF, or an invalid one', async () => {
      await refused(card(), 400, 'cpf_required');
      await refused(card({ cpf: '12345678900' }), 400, 'invalid_cpf');
      await refused(card({ cpf: nextCpf(), holderCpf: '11111111111' }), 400, 'invalid_holder_cpf');
    });

    it('an address without a CEP', async () => {
      const noCep = await professional();
      await t.prisma.address.updateMany({ where: { userId: noCep }, data: { zipCode: null } });
      const res = await (await t.as(noCep)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }));
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('address_required');
      expect(await requestsFor(noCep)).toHaveLength(0);
      // Nothing is left half done: the claim is free.
      expect((await t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: noCep } })).activationStartedAt).toBeNull();
    });
  });

  it('a card valid through 04/2027 is accepted', async () => {
    const pro = await professional();
    const res = await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ expiryMonth: 4, expiryYear: 2027, cpf: nextCpf() }));
    expect(res.status).toBe(201);
  });

  it("someone else's card: the holder's CPF goes with the card, the customer stays the professional", async () => {
    const pro = await professional();
    const proCpf = nextCpf();
    const holderCpf = nextCpf();
    const res = await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: proCpf, holderCpf, holderName: 'JOAO SOUZA' }));
    expect(res.status).toBe(201);
    const [sent] = await requestsFor(pro);
    expect(sent.creditCardHolderInfo).toMatchObject({ cpfCnpj: holderCpf, name: 'JOAO SOUZA' });
    expect(asaas.customers.find((c) => c.externalReference === pro)).toMatchObject({ cpfCnpj: proCpf });
  });

  it('a CPF already in another account is refused', async () => {
    const first = await professional();
    const shared = nextCpf();
    expect((await (await t.as(first)).post('/subscriptions/me/activate').send(card({ cpf: shared }))).status).toBe(201);
    const second = await professional();
    const res = await (await t.as(second)).post('/subscriptions/me/activate').send(card({ cpf: shared }));
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('cpf_in_use');
    expect(await requestsFor(second)).toHaveLength(0);
  });

  it('once billing has a CPF, the verification cannot switch to another one', async () => {
    const pro = await professional();
    await t.prisma.professionalProfile.update({ where: { userId: pro }, data: { verifiedAt: null } });
    expect((await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }))).status).toBe(201);
    const urls = (await (await t.as(pro)).post('/professionals/me/verification/upload-urls')).body;
    const paths = { documentFrontPath: urls.documentFront.path, documentBackPath: urls.documentBack.path, selfiePath: urls.selfie.path };
    const res = await (await t.as(pro)).post('/professionals/me/verification').send({ cpf: nextCpf(), birthDate: '1990-05-21', ...paths });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('cpf_mismatch');
  });

  describe('end of the free period and cancelling', () => {
    const DAY = 86_400_000;
    const working = async (pro: string): Promise<boolean> => (await (await t.as(pro)).get('/users/me')).body.professional.working;
    const subscriptionOf = (pro: string) => t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } });
    const register = async (pro: string) =>
      expect((await (await t.as(pro)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }))).status).toBe(201);

    /** Whether a client looking at the pro's category in Leopoldina finds them in the showcase. */
    async function listed(pro: string): Promise<boolean> {
      const { categoryId } = await t.prisma.professionalCategory.findFirstOrThrow({ where: { professionalId: pro } });
      const client = await fx.user('Cliente');
      const res = await (await t.as(client)).get('/professionals').query({ categoryId, cityId: CITIES.Leopoldina.id });
      expect(res.status).toBe(200);
      return (res.body as { id: string }[]).some((p) => p.id === pro);
    }

    it('with a card, the professional keeps working while the first charge is being confirmed', async () => {
      const pro = await professional();
      await register(pro);
      // Midnight of 01/04 has passed and Asaas has not confirmed the charge yet: still TRIAL, still working.
      await t.prisma.subscription.update({ where: { professionalId: pro }, data: { trialEndsAt: new Date(Date.now() - 2 * 3600_000) } });
      expect(await working(pro)).toBe(true);
      expect(await listed(pro)).toBe(true);
      // Days later with no answer at all (more than the grace days): paused, like a late payment.
      await t.prisma.subscription.update({ where: { professionalId: pro }, data: { trialEndsAt: new Date(Date.now() - 6 * DAY) } });
      expect(await working(pro)).toBe(false);
      expect(await listed(pro)).toBe(false);
    });

    it('without a card, the professional is paused as soon as the free period ends', async () => {
      const pro = await professional();
      await t.prisma.subscription.update({ where: { professionalId: pro }, data: { trialEndsAt: new Date(Date.now() - 2 * 3600_000) } });
      expect(await working(pro)).toBe(false);
      expect(await listed(pro)).toBe(false);
    });

    it('the first charge confirmed after the free period makes the subscription active', async () => {
      const pro = await professional();
      await register(pro);
      await t.prisma.subscription.update({ where: { professionalId: pro }, data: { trialEndsAt: new Date(Date.now() - 2 * 3600_000) } });
      const sub = await subscriptionOf(pro);
      const customer = asaas.customers.find((c) => c.externalReference === pro)!.id;
      const today = toAsaasDate(new Date());
      const res = await request(t.app.getHttpServer())
        .post('/webhooks/asaas')
        .set('asaas-access-token', 'test-webhook-token')
        .send({
          id: `evt_${pro}_first`,
          event: 'PAYMENT_CONFIRMED',
          payment: {
            id: `pay_${pro}_first`,
            customer,
            subscription: sub.asaasSubscriptionId,
            value: 25,
            dueDate: today,
            confirmedDate: today,
          },
        });
      expect(res.status).toBe(200);
      expect((await subscriptionOf(pro)).status).toBe('ACTIVE');
      expect(await working(pro)).toBe(true);
    });

    it('cancelling during the free period stops Asaas and forgets the card, and it stays free until its last day', async () => {
      const pro = await professional();
      await register(pro);
      const res = await (await t.as(pro)).post('/subscriptions/me/cancel');
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ status: 'TRIAL', card: null, nextChargeAt: null, accessUntil: null });
      expect(await liveAsaasSubscriptions(pro)).toHaveLength(0);
      // Still working, and now warned like anyone without a card.
      const me = (await (await t.as(pro)).get('/users/me')).body.professional;
      expect(me.working).toBe(true);
      expect(me.cardRequiredBy).toBe(FREE_PERIOD_END.toISOString());
      // Coming back later registers a new subscription, and still only one is live.
      const again = await (await t.as(pro)).post('/subscriptions/me/activate').send(card());
      expect(again.status).toBe(201);
      expect(again.body).toMatchObject({ status: 'TRIAL', card: { last4: '8275' } });
      expect(await liveAsaasSubscriptions(pro)).toHaveLength(1);
    });

    it('cancelling with a month already paid keeps the professional working until it ends, and a new card is charged only then', async () => {
      const pro = await professional();
      await register(pro);
      const paidUntil = new Date(Date.now() + 10 * DAY);
      const { asaasSubscriptionId } = await subscriptionOf(pro);
      asaas.payments.find((p) => p.subscription === asaasSubscriptionId)!.dueDate = toAsaasDate(paidUntil);
      await t.prisma.subscription.update({
        where: { professionalId: pro },
        data: { status: 'ACTIVE', trialEndsAt: new Date(Date.now() - 20 * DAY), nextChargeAt: paidUntil },
      });

      const res = await (await t.as(pro)).post('/subscriptions/me/cancel');
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        status: 'CANCELLED',
        card: null,
        nextChargeAt: null,
        accessUntil: startOfBrasiliaDay(paidUntil).toISOString(),
      });
      expect(await liveAsaasSubscriptions(pro)).toHaveLength(0);
      expect(await working(pro)).toBe(true);
      expect(await listed(pro)).toBe(true);

      // A new card during the paid time: first charged when it runs out, not today.
      const again = await (await t.as(pro)).post('/subscriptions/me/activate').send(card());
      expect(again.status).toBe(201);
      expect(again.body).toMatchObject({ status: 'ACTIVE', accessUntil: null });
      expect((await requestsFor(pro)).at(-1)!.nextDueDate).toBe(toAsaasDate(paidUntil));

      // Cancelled again and the paid time over: paused.
      await (await t.as(pro)).post('/subscriptions/me/cancel');
      await t.prisma.subscription.update({ where: { professionalId: pro }, data: { accessUntil: new Date(Date.now() - 60_000) } });
      expect(await working(pro)).toBe(false);
      expect(await listed(pro)).toBe(false);
    });

    it('cancelling with a late payment pauses at once: there is no paid time left', async () => {
      const pro = await professional();
      await register(pro);
      await t.prisma.subscription.update({
        where: { professionalId: pro },
        data: { status: 'OVERDUE', trialEndsAt: new Date(Date.now() - 20 * DAY), overdueSince: new Date(Date.now() - DAY) },
      });
      const res = await (await t.as(pro)).post('/subscriptions/me/cancel');
      expect(res.body).toMatchObject({ status: 'CANCELLED', accessUntil: null });
      expect(await working(pro)).toBe(false);
    });
  });

  it('7 days before the first charge: card holders hear when and how much, the others to register a card', async () => {
    const withCard = await professional();
    expect((await (await t.as(withCard)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }))).status).toBe(201);
    const withoutCard = await professional();
    const inSixAndAHalfDays = new Date(Date.now() + 6.5 * 86_400_000);
    await t.prisma.subscription.updateMany({
      where: { professionalId: { in: [withCard, withoutCard] } },
      data: { trialEndsAt: inSixAndAHalfDays },
    });

    await t.app.get(SubscriptionsService).processTrialWarnings();

    const [toCardHolder] = await t.prisma.notification.findMany({ where: { userId: withCard } });
    expect(toCardHolder.body).toContain('R$ 25');
    expect(toCardHolder.data).toMatchObject({ type: 'subscription.first_charge_soon' });
    const [toTheOther] = await t.prisma.notification.findMany({ where: { userId: withoutCard } });
    expect(toTheOther.data).toMatchObject({ type: 'subscription.trial_ending' });
  });

  it('only a professional can register a card', async () => {
    const client = await fx.user('Cliente');
    expect((await (await t.as(client)).post('/subscriptions/me/activate').send(card({ cpf: nextCpf() }))).status).toBe(403);
  });
});
