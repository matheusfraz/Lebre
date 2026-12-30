import { toAsaasDate } from '../../src/integrations/asaas/asaas-dates';
import { FREE_PERIOD_END } from '../../src/modules/subscriptions/free-trial';
import { SubscriptionsService } from '../../src/modules/subscriptions/subscriptions.service';
import { ADMIN_CLAIMS, createTestApp, type TestApp } from '../support/app';
import { CITIES, Fixtures, Flow } from '../support/fixtures';

/**
 * Becoming a professional: profile first, then CPF, birth date, document and selfie (under review, not shown
 * to clients), approval or refusal with a reason on the admin site, and only then the card. Approved
 * professionals work without a card during the free period; after it, without a subscription in good
 * standing, they are paused: no new orders or quotes, but the services already booked go on and the
 * profile, ratings and verification stay.
 */
describe('Professional verification', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });

  afterAll(() => t.close());

  // Valid CPFs (check digits), one per test so the "one CPF per account" rule never gets in the way.
  // Not used by the other test files (the database is shared).
  const CPFS = [
    '526.018.159-06',
    '083.016.613-05',
    '186.091.390-34',
    '996.030.824-30',
    '628.194.821-12',
    '993.518.190-19',
    '937.865.797-41',
    '543.231.948-97',
    '757.491.186-06',
    '252.760.189-87',
    '935.411.347-80',
    '168.995.350-09',
    '390.533.447-05',
    '714.602.380-01',
    '111.444.777-35',
    '731.846.205-90',
  ];
  let nextCpfIndex = 0;
  const nextCpf = () => CPFS[nextCpfIndex++];

  /** A professional who just created the profile: not verified yet, on the free period. */
  async function newProfessional(category?: string) {
    const pro = await fx.professional(category ?? (await fx.category()), 'Novo profissional');
    await t.prisma.professionalProfile.update({ where: { userId: pro }, data: { verifiedAt: null } });
    return pro;
  }

  async function submit(pro: string, overrides: Record<string, string> = {}) {
    const agent = await t.as(pro);
    const urls = (await agent.post('/professionals/me/verification/upload-urls')).body;
    return agent.post('/professionals/me/verification').send({
      cpf: nextCpf(),
      birthDate: '1990-05-21',
      documentFrontPath: urls.documentFront.path,
      documentBackPath: urls.documentBack.path,
      selfiePath: urls.selfie.path,
      ...overrides,
    });
  }

  const me = async (userId: string) => (await (await t.as(userId)).get('/users/me')).body.professional;
  const admin = async () => t.as(await fx.admin(), ADMIN_CLAIMS);
  const notificationsOf = (userId: string) => t.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });

  describe('CPF check', () => {
    it('refuses wrong check digits and repeated digits, accepts a valid CPF', async () => {
      const pro = await newProfessional();
      const agent = await t.as(pro);
      for (const cpf of ['811.728.390-51', '111.111.111-11']) {
        const res = await agent.post('/professionals/me/cpf/check').send({ cpf });
        expect(res.status).toBe(400);
        expect(res.body.code).toBe('invalid_cpf');
      }
      expect((await agent.post('/professionals/me/cpf/check').send({ cpf: 'abc' })).status).toBe(400);
      const ok = await agent.post('/professionals/me/cpf/check').send({ cpf: '81172839050' });
      expect(ok.status).toBe(201);
      expect(ok.body).toEqual({ valid: true });
    });

    it('says when the CPF already belongs to another professional, never to whom', async () => {
      const first = await newProfessional();
      const cpf = nextCpf();
      expect((await submit(first, { cpf })).status).toBe(201);

      const second = await newProfessional();
      const res = await (await t.as(second)).post('/professionals/me/cpf/check').send({ cpf });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('cpf_in_use');
      expect(JSON.stringify(res.body)).not.toContain(first);
      // The owner checking it again is fine.
      expect((await (await t.as(first)).post('/professionals/me/cpf/check').send({ cpf })).status).toBe(201);
    });

    it('is only for professional profiles', async () => {
      const client = await fx.user();
      expect((await (await t.as(client)).post('/professionals/me/cpf/check').send({ cpf: CPFS[0] })).status).toBe(403);
    });
  });

  describe('sending the documents', () => {
    it('needs 18 years or more and a real birth date', async () => {
      const pro = await newProfessional();
      const today = new Date();
      const seventeen = `${today.getUTCFullYear() - 17}-01-01`;
      const underage = await submit(pro, { birthDate: seventeen });
      expect(underage.status).toBe(400);
      expect(underage.body.code).toBe('underage');
      const noSuchDay = await submit(pro, { birthDate: '2001-02-30' });
      expect(noSuchDay.status).toBe(400);
      expect(noSuchDay.body.code).toBe('invalid_birth_date');
      expect((await submit(pro, { birthDate: '21/05/1990' })).status).toBe(400);
      expect(await t.prisma.verification.count({ where: { professionalId: pro } })).toBe(0);
    });

    it('puts the profile under review: hidden from clients, no orders, no quotes', async () => {
      const category = await fx.category();
      const pro = await newProfessional(category);
      const res = await submit(pro);
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ status: 'PENDING' });
      expect(await me(pro)).toMatchObject({
        verifiedAt: null,
        verification: { status: 'PENDING', reason: null },
        subscriptionActive: true,
        working: false,
      });

      // A second submission while one is under review is refused.
      const again = await submit(pro);
      expect(again.status).toBe(409);
      expect(again.body.code).toBe('verification_pending');

      // Not shown to clients and no direct orders.
      const client = await fx.user();
      const addressId = await fx.address(client);
      const showcase = await (await t.as(client)).get('/professionals').query({ categoryId: category, cityId: CITIES.Leopoldina.id });
      expect(showcase.body.map((p: { id: string }) => p.id)).not.toContain(pro);
      const direct = await (await t.as(client)).post('/orders').send({
        type: 'DIRECT',
        targetProfessionalId: pro,
        categoryId: category,
        addressId,
        description: 'Trocar a resistência do chuveiro.',
      });
      expect(direct.status).toBe(400);

      // An open order of the category does not reach them either.
      const order = await flow.openOrder(client, category, addressId);
      expect((await (await t.as(pro)).get('/orders/available')).body).toEqual([]);
      const quote = await (
        await t.as(pro)
      )
        .post(`/orders/${order.id}/quotes`)
        .send({ amountCents: 20_000, message: 'Faço amanhã.', starts: [new Date(Date.now() + 2 * 86_400_000).toISOString()] });
      expect(quote.status).toBe(403);
    });
  });

  describe('review on the admin site', () => {
    it('shows the admin the CPF and birth date with the files, to check on the Receita site', async () => {
      const pro = await newProfessional();
      const cpf = nextCpf();
      const sent = await submit(pro, { cpf, birthDate: '1985-11-02' });
      const files = await (await admin()).get(`/admin/verifications/${sent.body.id}/files`);
      expect(files.status).toBe(200);
      expect(files.body).toMatchObject({ cpf: cpf.replace(/\D/g, ''), birthDate: '1985-11-02' });
      // The list does not carry the CPF.
      const list = (await (await admin()).get('/admin/verifications')).body as Record<string, unknown>[];
      expect(JSON.stringify(list)).not.toContain(cpf.replace(/\D/g, ''));
    });

    it('a refusal tells the professional why, and they can send again', async () => {
      const pro = await newProfessional();
      const cpf = nextCpf();
      const sent = await submit(pro, { cpf });
      const reason = 'A selfie ficou escura, não dá para ver o rosto.';
      expect(
        (await (await admin()).post(`/admin/verifications/${sent.body.id}/review`).send({ decision: 'REJECTED', reason })).status,
      ).toBe(201);

      expect(await me(pro)).toMatchObject({ verifiedAt: null, verification: { status: 'REJECTED', reason }, working: false });
      const [notice] = await notificationsOf(pro);
      expect(notice.data).toMatchObject({ type: 'verification.rejected' });
      expect(notice.body).toContain(reason);

      // Sending again (same CPF: it is theirs) opens a new review.
      const again = await submit(pro, { cpf });
      expect(again.status).toBe(201);
      expect((await me(pro)).verification).toMatchObject({ status: 'PENDING' });
    });

    it('an approval puts the professional to work without a card during the free period, and tells them', async () => {
      const pro = await newProfessional();
      const sent = await submit(pro);
      expect((await (await admin()).post(`/admin/verifications/${sent.body.id}/review`).send({ decision: 'APPROVED' })).status).toBe(201);

      const state = await me(pro);
      expect(state).toMatchObject({ verification: { status: 'APPROVED' }, subscriptionActive: true, working: true });
      expect(state.verifiedAt).not.toBeNull();
      expect(new Date(state.cardRequiredBy).getTime()).toBeGreaterThan(Date.now());
      const [notice] = await notificationsOf(pro);
      expect(notice.data).toMatchObject({ type: 'verification.approved' });
      expect(notice.body).toContain('já aparece');

      // Approved is for good: no new documents.
      const again = await submit(pro);
      expect(again.status).toBe(409);
      expect(again.body.code).toBe('already_verified');
    });

    it('approved after the free period: the notice asks for the card, and the profile waits for it', async () => {
      const pro = await newProfessional();
      await t.prisma.subscription.update({ where: { professionalId: pro }, data: { trialEndsAt: new Date(Date.now() - 1000) } });
      const sent = await submit(pro);
      await (await admin()).post(`/admin/verifications/${sent.body.id}/review`).send({ decision: 'APPROVED' });
      expect(await me(pro)).toMatchObject({ subscriptionActive: false, working: false });
      const [notice] = await notificationsOf(pro);
      expect(notice.body).toContain('Cadastre o cartão');
    });

    it('approved with the card already registered: working at once, and the notice says when it is first charged', async () => {
      const pro = await newProfessional();
      await t.prisma.subscription.update({
        where: { professionalId: pro },
        data: {
          trialEndsAt: new Date(Date.now() - 1000),
          asaasSubscriptionId: `sub_wait_${pro}`,
          billingMethod: 'CARD',
          chargeOnHold: true,
        },
      });
      const sent = await submit(pro);
      await (await admin()).post(`/admin/verifications/${sent.body.id}/review`).send({ decision: 'APPROVED' });
      expect(await me(pro)).toMatchObject({ subscriptionActive: true, working: true });
      const [, month, day] = toAsaasDate(new Date(Date.now() + 86_400_000)).split('-');
      const [notice] = await notificationsOf(pro);
      expect(notice.body).toContain(`A primeira cobrança de R$ 25 no seu cartão é em ${day}/${month}.`);
    });
  });

  describe('paused after the free period without a card', () => {
    it('stops new work, keeps the booked services, and comes back with the subscription', async () => {
      const category = await fx.category();
      const pro = await fx.professional(category);
      const client = await fx.user();
      const addressId = await fx.address(client);
      const { booking } = await flow.booking(client, pro, category, addressId);
      // An order that reached them while still active.
      const order = await flow.openOrder(client, category, addressId, 'Instalar a pia da cozinha.');
      expect((await (await t.as(pro)).get('/orders/available')).body.map((o: { id: string }) => o.id)).toContain(order.id);

      // The free period ends: no card.
      await t.prisma.subscription.update({ where: { professionalId: pro }, data: { trialEndsAt: new Date(Date.now() - 1000) } });
      expect(await me(pro)).toMatchObject({ subscriptionActive: false, working: false, activeJobs: 1 });
      expect((await me(pro)).verifiedAt).not.toBeNull();

      // No new orders, no quotes (not even on the order seen before), no direct orders.
      expect((await (await t.as(pro)).get('/orders/available')).body).toEqual([]);
      const quote = await (
        await t.as(pro)
      )
        .post(`/orders/${order.id}/quotes`)
        .send({ amountCents: 20_000, message: 'Faço amanhã.', starts: [new Date(Date.now() + 2 * 86_400_000).toISOString()] });
      expect(quote.status).toBe(403);
      expect(quote.body.code).toBe('professional_not_active');
      const direct = await (await t.as(client)).post('/orders').send({
        type: 'DIRECT',
        targetProfessionalId: pro,
        categoryId: category,
        addressId,
        description: 'Trocar a torneira.',
      });
      expect(direct.status).toBe(400);

      // The service booked before goes on to the end.
      await flow.complete(client, pro, booking.id);

      // Card registered (subscription active): back at once, same verification.
      await t.prisma.subscription.update({ where: { professionalId: pro }, data: { status: 'ACTIVE', asaasSubscriptionId: `sub_${pro}` } });
      expect(await me(pro)).toMatchObject({ subscriptionActive: true, working: true, cardRequiredBy: null });
    });
  });

  describe('warnings before the free period ends', () => {
    it('without a card: 30, 7 and 1 days before, only to verified professionals', async () => {
      const warned: Record<number, string> = {};
      for (const days of [30, 7, 1]) {
        const pro = await fx.professional(await fx.category());
        await t.prisma.subscription.update({
          where: { professionalId: pro },
          data: { trialEndsAt: new Date(Date.now() + (days - 0.5) * 86_400_000) },
        });
        warned[days] = pro;
      }
      const notOnADay = await fx.professional(await fx.category());
      await t.prisma.subscription.update({
        where: { professionalId: notOnADay },
        data: { trialEndsAt: new Date(Date.now() + 14.5 * 86_400_000) },
      });
      const underReview = await newProfessional();
      await t.prisma.subscription.update({
        where: { professionalId: underReview },
        data: { trialEndsAt: new Date(Date.now() + 6.5 * 86_400_000) },
      });

      await t.app.get(SubscriptionsService).processTrialWarnings();

      expect((await notificationsOf(warned[30]))[0].title).toBe('Seu período grátis acaba em 30 dias');
      expect((await notificationsOf(warned[7]))[0].title).toBe('Seu período grátis acaba em 7 dias');
      expect((await notificationsOf(warned[1]))[0].title).toBe('Seu período grátis acaba hoje');
      expect(await notificationsOf(notOnADay)).toHaveLength(0);
      expect(await notificationsOf(underReview)).toHaveLength(0);
    });
  });

  it('the free period ends on 31/03/2027 (first day without it: 01/04 in Brasília)', () => {
    expect(FREE_PERIOD_END.toISOString()).toBe('2027-04-01T03:00:00.000Z');
  });
});
