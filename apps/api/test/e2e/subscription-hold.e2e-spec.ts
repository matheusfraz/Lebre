import request from 'supertest';
import { AsaasService } from '../../src/integrations/asaas/asaas.service';
import { toAsaasDate } from '../../src/integrations/asaas/asaas-dates';
import { monthAfter } from '../../src/modules/subscriptions/charges.service';
import { FREE_PERIOD_END } from '../../src/modules/subscriptions/free-trial';
import { SubscriptionsService } from '../../src/modules/subscriptions/subscriptions.service';
import { createTestApp, type TestApp } from '../support/app';
import type { FakeAsaasService } from '../support/fake-asaas';
import { Fixtures, testPhone } from '../support/fixtures';

const DAY = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * DAY);
// Not used by the other test files (the database is shared).
const CPFS = ['60471823058', '60472614932', '60473406870', '60474198790', '60474990664', '60475782500', '60476574439', '60477366376'];

/** A card registered before the identity is verified is only charged once it is. */
describe('Card charge on hold until the verification', () => {
  let t: TestApp;
  let fx: Fixtures;
  let asaas: FakeAsaasService;
  let subscriptions: SubscriptionsService;
  let cpfs = [...CPFS];

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    asaas = t.app.get<AsaasService, FakeAsaasService>(AsaasService);
    subscriptions = t.app.get(SubscriptionsService);
    cpfs = [...CPFS];
  });

  afterAll(() => t.close());

  async function professional({ trialEndsAt = FREE_PERIOD_END, verified = false } = {}): Promise<string> {
    const id = await fx.professional(await fx.category());
    await t.prisma.user.update({ where: { id }, data: { email: `hold-${id.slice(0, 8)}@example.com`, phone: testPhone() } });
    const addressId = await fx.address(id, 'Rua das Flores, 120');
    await t.prisma.address.update({ where: { id: addressId }, data: { zipCode: '36700-000', isDefault: true } });
    await t.prisma.subscription.update({ where: { professionalId: id }, data: { trialEndsAt } });
    if (!verified) await t.prisma.professionalProfile.update({ where: { userId: id }, data: { verifiedAt: null } });
    return id;
  }

  const register = async (pro: string) =>
    (await t.as(pro)).post('/subscriptions/me/activate').send({
      number: '5263837253278275',
      expiryMonth: 12,
      expiryYear: 2030,
      ccv: '318',
      holderName: 'MARIA A SOUZA',
      cpf: cpfs.pop(),
    });
  const row = (pro: string) => t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } });
  const mine = async (pro: string) => (await (await t.as(pro)).get('/subscriptions/me')).body;
  const me = async (pro: string) => (await (await t.as(pro)).get('/users/me')).body.professional;
  const approve = (pro: string) => t.prisma.professionalProfile.update({ where: { userId: pro }, data: { verifiedAt: new Date() } });
  /** What Asaas holds: the open charges and the day of the one after them. */
  const inAsaas = async (pro: string) => {
    const { asaasSubscriptionId: id } = await row(pro);
    return {
      due: asaas.payments.filter((p) => p.subscription === id && !p.deleted).map((p) => p.dueDate),
      next: asaas.subscriptions.find((s) => s.id === id)?.nextDueDate,
    };
  };

  it('approved in the free period: charged on 01/04/2027, not before the approval', async () => {
    const pro = await professional();
    const res = await register(pro);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'TRIAL', chargeOnHold: true, nextChargeAt: null, card: { last4: '8275' } });
    const [waiting] = (await inAsaas(pro)).due;
    expect(waiting > '2027-09-01').toBe(true);

    // Not approved: the job leaves it alone.
    await subscriptions.processHeldCharges();
    expect((await inAsaas(pro)).due).toEqual([waiting]);

    await approve(pro);
    await subscriptions.processHeldCharges();
    expect(await inAsaas(pro)).toEqual({ due: ['2027-04-01'], next: '2027-05-01' });
    expect(await mine(pro)).toMatchObject({ status: 'TRIAL', chargeOnHold: false, nextChargeAt: '2027-04-01T15:00:00.000Z' });
  });

  it('free period over: no charge while not approved, then the day after the approval', async () => {
    const pro = await professional({ trialEndsAt: inDays(-20) });
    expect((await register(pro)).body).toMatchObject({ status: 'TRIAL', chargeOnHold: true, nextChargeAt: null });
    expect((await inAsaas(pro)).due[0] > toAsaasDate(inDays(170))).toBe(true);
    expect((await me(pro)).working).toBe(false); // not verified

    await approve(pro);
    // Working at once, even before the charge is moved.
    expect((await me(pro)).working).toBe(true);
    await subscriptions.processHeldCharges();
    const tomorrow = toAsaasDate(inDays(1));
    expect(await inAsaas(pro)).toEqual({ due: [tomorrow], next: toAsaasDate(monthAfter(inDays(1))) });
    expect(await row(pro)).toMatchObject({ status: 'ACTIVE', chargeOnHold: false });
    expect(toAsaasDate((await row(pro)).nextChargeAt!)).toBe(tomorrow);
    expect((await me(pro)).working).toBe(true);
  });

  it('Asaas does not answer: stays on hold, uncharged, and the next minute moves it', async () => {
    const pro = await professional();
    await register(pro);
    const [waiting] = (await inAsaas(pro)).due;
    await approve(pro);
    asaas.loseMove = true;
    await subscriptions.processHeldCharges();
    expect((await inAsaas(pro)).due).toEqual([waiting]);
    expect((await row(pro)).chargeOnHold).toBe(true);
    await subscriptions.processHeldCharges();
    expect((await inAsaas(pro)).due).toEqual(['2027-04-01']);
  });

  it('a late notice of the creation, with the far day, does not bring it back', async () => {
    const pro = await professional();
    await register(pro);
    const { asaasSubscriptionId } = await row(pro);
    const charge = { ...asaas.payments.find((p) => p.subscription === asaasSubscriptionId)! };
    await approve(pro);
    await subscriptions.processHeldCharges();
    const res = await request(t.app.getHttpServer())
      .post('/webhooks/asaas')
      .set('asaas-access-token', 'test-webhook-token')
      .send({ id: `evt_hold_${pro}`, event: 'PAYMENT_CREATED', payment: charge });
    expect(res.status).toBe(200);
    expect((await mine(pro)).nextChargeAt).toBe('2027-04-01T15:00:00.000Z');
  });

  it('never approved: pushed ahead before its day comes', async () => {
    const pro = await professional({ trialEndsAt: inDays(-150) });
    await register(pro);
    const { id, asaasSubscriptionId } = await row(pro);
    asaas.payments.find((p) => p.subscription === asaasSubscriptionId)!.dueDate = toAsaasDate(inDays(20));
    await t.prisma.subscription.update({ where: { id }, data: { nextChargeAt: inDays(20) } });
    await subscriptions.processHeldCharges();
    expect((await inAsaas(pro)).due).toEqual([toAsaasDate(inDays(180))]);
    expect(await row(pro)).toMatchObject({ status: 'TRIAL', chargeOnHold: true });
  });

  it('cancelling while it waits ends the charge and gives no time that was not theirs', async () => {
    const pro = await professional({ trialEndsAt: inDays(-20) });
    await register(pro);
    const { asaasSubscriptionId } = await row(pro);
    expect((await (await t.as(pro)).post('/subscriptions/me/cancel')).body).toMatchObject({
      status: 'CANCELLED',
      chargeOnHold: false,
      accessUntil: null,
      card: null,
    });
    expect(asaas.subscriptions.find((s) => s.id === asaasSubscriptionId)!.deleted).toBe(true);
    await approve(pro);
    expect((await me(pro)).working).toBe(false);
  });

  it('already verified: nothing waits, first charge on 01/04/2027', async () => {
    const pro = await professional({ verified: true });
    expect((await register(pro)).body).toMatchObject({ chargeOnHold: false, nextChargeAt: '2027-04-01T15:00:00.000Z' });
    expect((await inAsaas(pro)).due).toEqual(['2027-04-01']);
  });
});
