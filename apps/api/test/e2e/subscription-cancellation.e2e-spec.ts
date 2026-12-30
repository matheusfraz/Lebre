import { AsaasService } from '../../src/integrations/asaas/asaas.service';
import { fromAsaasDate, startOfBrasiliaDay, toAsaasDate } from '../../src/integrations/asaas/asaas-dates';
import { accessEndOf } from '../../src/modules/subscriptions/billing-period';
import { monthAfter } from '../../src/modules/subscriptions/charges.service';
import { subscriptionInGoodStanding } from '../../src/modules/subscriptions/standing';
import { SubscriptionsService } from '../../src/modules/subscriptions/subscriptions.service';
import { createTestApp, type TestApp } from '../support/app';
import type { FakeAsaasService } from '../support/fake-asaas';
import { cpfFrom, Fixtures, Flow, inDays } from '../support/fixtures';

const DAY = 86_400_000;
const card = { number: '5263837253278275', expiryMonth: 12, expiryYear: 2030, ccv: '318', holderName: 'MARIA A SOUZA' };

/**
 * Cancelling only stops the next charge: the professional works until the end of the last day paid, and after it
 * finishes what they already had, without new orders.
 */
describe('Cancelled subscription', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;
  let asaas: FakeAsaasService;
  let category: string;
  let client: string;
  let addressId: string;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
    asaas = t.app.get<AsaasService, FakeAsaasService>(AsaasService);
  });
  beforeEach(async () => {
    category = await fx.category();
    client = await fx.user();
    addressId = await fx.address(client);
  });
  afterAll(() => t.close());

  const row = (pro: string) => t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } });
  const setRow = (pro: string, data: Record<string, unknown>) => t.prisma.subscription.update({ where: { professionalId: pro }, data });
  const get = async (user: string, path: string) => (await (await t.as(user)).get(path)).body;
  const me = async (pro: string) => (await get(pro, '/users/me')).professional;
  const available = async (pro: string) => ((await get(pro, '/orders/available')) as { id: string }[]).map((o) => o.id);
  const quoteOn = async (pro: string, orderId: string) =>
    (await t.as(pro))
      .post(`/orders/${orderId}/quotes`)
      .send({ amountCents: 20_000, message: 'Faço amanhã.', starts: [inDays(2).toISOString()] });
  const sendDirect = async (pro: string) =>
    (await t.as(client)).post('/orders').send({
      type: 'DIRECT',
      targetProfessionalId: pro,
      categoryId: category,
      addressId,
      description: 'Trocar a torneira.',
    });

  /** Paid until `days` from now, then cancelled in the app. */
  async function cancelledPro(days = 10): Promise<string> {
    const pro = await fx.professional(category);
    await setRow(pro, {
      status: 'ACTIVE',
      trialEndsAt: new Date(Date.now() - 20 * DAY),
      nextChargeAt: fromAsaasDate(toAsaasDate(inDays(days))),
    });
    expect((await (await t.as(pro)).post('/subscriptions/me/cancel')).status).toBe(201);
    return pro;
  }
  const endNow = (pro: string) => setRow(pro, { accessUntil: new Date(Date.now() - 1000) });

  it('paid on 01/01 and cancelled: works through 31/01 23:59 in Brasília, and stops at 00:00 of 01/02', () => {
    const accessUntil = accessEndOf(monthAfter(fromAsaasDate('2027-01-01')!));
    expect(accessUntil.toISOString()).toBe('2027-02-01T03:00:00.000Z');
    const s = {
      status: 'CANCELLED',
      trialEndsAt: new Date(0),
      overdueSince: null,
      asaasSubscriptionId: null,
      accessUntil,
      chargeOnHold: false,
    };
    expect(subscriptionInGoodStanding(s, new Date('2027-01-31T23:59:59-03:00').getTime())).toBe(true);
    expect(subscriptionInGoodStanding(s, new Date('2027-02-01T00:00:00-03:00').getTime())).toBe(false);
  });

  it('gets new orders until the last day paid, and the app is told which it is', async () => {
    const pro = await cancelledPro();
    const { accessUntil } = await row(pro);
    expect(accessUntil).toEqual(startOfBrasiliaDay(inDays(10)));
    expect(await me(pro)).toMatchObject({ working: true, subscriptionStatus: 'CANCELLED', accessUntil: accessUntil!.toISOString() });
    const order = await flow.openOrder(client, category, addressId);
    expect(await available(pro)).toContain(order.id);
    expect((await quoteOn(pro, order.id)).status).toBe(201);
  });

  it('cancelling on the very day of the next charge: the month paid is already over', async () => {
    const pro = await cancelledPro(0);
    expect(await row(pro)).toMatchObject({ status: 'CANCELLED', accessUntil: null });
    expect((await me(pro)).working).toBe(false);
  });

  it('a card payment made just before cancelling counts, even with its notice still on the way', async () => {
    const pro = await fx.professional(category);
    await setRow(pro, {
      status: 'ACTIVE',
      billingMethod: 'CARD',
      asaasSubscriptionId: `sub_${pro}`,
      trialEndsAt: new Date(0),
      nextChargeAt: fromAsaasDate(toAsaasDate(new Date())),
    });
    Object.assign(asaas.charge(`sub_${pro}`, toAsaasDate(new Date())), { status: 'CONFIRMED', confirmedDate: toAsaasDate(new Date()) });
    await (await t.as(pro)).post('/subscriptions/me/cancel');
    expect((await row(pro)).accessUntil!.getTime()).toBeGreaterThan(Date.now() + 26 * DAY);
  });

  it.each(['card', 'pix'])('reactivating by %s before the end charges nothing for the days already paid', async (way) => {
    const pro = await fx.professional(category);
    await t.prisma.user.update({ where: { id: pro }, data: { email: `back-${pro.slice(0, 8)}@example.com` } });
    await t.prisma.address.update({ where: { id: await fx.address(pro) }, data: { zipCode: '36700-000', isDefault: true } });
    const paidUntil = fromAsaasDate(toAsaasDate(inDays(10)))!;
    await setRow(pro, { status: 'ACTIVE', trialEndsAt: new Date(Date.now() - 20 * DAY), nextChargeAt: paidUntil });
    const agent = await t.as(pro);
    await agent.post('/subscriptions/me/cancel');

    const cpf = cpfFrom(way === 'card' ? 300_000_001 : 300_000_002);
    const back = await (way === 'card'
      ? agent.post('/subscriptions/me/activate').send({ ...card, cpf })
      : agent.post('/subscriptions/me/pix').send({ cpf }));
    expect(back.body).toMatchObject({ status: 'ACTIVE', accessUntil: null, nextChargeAt: paidUntil.toISOString() });
    const { asaasSubscriptionId } = await row(pro);
    expect(asaas.payments.filter((p) => p.subscription === asaasSubscriptionId)).toMatchObject([{ dueDate: toAsaasDate(paidUntil) }]);

    // Cancelling and coming back over and over never moves the end.
    const again = await agent.post('/subscriptions/me/cancel');
    expect(again.body).toMatchObject({ status: 'CANCELLED', accessUntil: startOfBrasiliaDay(paidUntil).toISOString() });
  });

  it('does not change to another plan on the days already paid', async () => {
    const pro = await cancelledPro();
    const res = await (await t.as(pro)).patch('/subscriptions/me/plan').send({ plan: 'PLUS' });
    expect([res.status, res.body.code]).toEqual([409, 'subscription_cancelled']);
  });

  describe('after the last day', () => {
    it('no new orders, open or direct, and the app is told how many the city had', async () => {
      const pro = await cancelledPro();
      const seen = await flow.openOrder(client, category, addressId);
      await endNow(pro);
      const later = await flow.openOrder(client, category, addressId);
      await flow.openOrder(client, await fx.category(), addressId); // Another category.
      await flow.openOrder(client, category, await fx.address(client, 'Rua Halfeld, 10', 'Juiz de Fora')); // Another city.

      expect(await me(pro)).toMatchObject({ working: false, subscriptionStatus: 'CANCELLED', accessUntil: null });
      expect(await available(pro)).toEqual([]);
      for (const order of [seen, later]) expect((await quoteOn(pro, order.id)).status).toBe(403);
      expect(await t.prisma.orderVisibility.count({ where: { orderId: later.id, professionalId: pro } })).toBe(0);
      expect((await sendDirect(pro)).status).toBe(400);
      expect(await get(pro, '/orders/nearby-count')).toEqual({ count: 2, days: 7 });
      expect((await (await t.as(client)).get('/orders/nearby-count')).status).toBe(403);
    });

    it('a service accepted on the last day goes on to the end: address, chat, completion and review', async () => {
      const pro = await cancelledPro();
      const { order, booking } = await flow.booking(client, pro, category, addressId);
      await endNow(pro);

      expect((await get(pro, `/orders/${order.id}`)).address.text).toBe('Rua das Flores, 120');
      expect(((await get(pro, '/bookings?as=professional')) as { id: string }[]).map((b) => b.id)).toContain(booking.id);
      const conversation = await t.prisma.conversation.findFirstOrThrow({ where: { clientId: client, professionalId: pro } });
      expect((await (await t.as(pro)).post(`/conversations/${conversation.id}/messages`).send({ text: 'Chego às 8h.' })).status).toBe(201);
      await flow.complete(client, pro, booking.id);
      const review = await (await t.as(client)).post(`/bookings/${booking.id}/reviews`).send({ stars: 5 });
      expect(review.status).toBe(201);
    });

    it('a direct order that came before cannot be quoted, only refused, until they subscribe again', async () => {
      const pro = await cancelledPro();
      const direct = await sendDirect(pro);
      expect(direct.status).toBe(201);
      await endNow(pro);
      expect(await available(pro)).toEqual([direct.body.id]);
      const refused = await quoteOn(pro, direct.body.id);
      expect([refused.status, refused.body.code]).toEqual([403, 'professional_not_active']);

      await setRow(pro, { status: 'ACTIVE', accessUntil: null });
      const quote = await quoteOn(pro, direct.body.id);
      expect(quote.status).toBe(201);
      const booking = await flow.accept(client, quote.body.id);
      await flow.complete(client, pro, booking.id);

      const other = await cancelledPro();
      const second = await sendDirect(other);
      await endNow(other);
      expect(
        (await (await t.as(other)).post(`/orders/${second.body.id}/decline`).send({ reason: 'Sem assinatura agora.' })).status,
      ).toBeLessThan(300);
    });

    it('a quote sent before the end can still be accepted', async () => {
      const pro = await cancelledPro();
      const order = await flow.openOrder(client, category, addressId);
      const quote = await flow.quote(pro, order.id);
      await endNow(pro);
      expect((await flow.accept(client, quote.id)).orderId).toBe(order.id);
    });

    it('an unpaid subscription past the grace days is the same', async () => {
      const pro = await fx.professional(category);
      const direct = await sendDirect(pro);
      await flow.openOrder(client, category, addressId);
      await setRow(pro, { status: 'OVERDUE', trialEndsAt: new Date(0), overdueSince: new Date(Date.now() - 6 * DAY) });
      expect(await me(pro)).toMatchObject({ working: false, subscriptionStatus: 'OVERDUE' });
      expect(await available(pro)).toEqual([direct.body.id]);
      expect((await quoteOn(pro, direct.body.id)).status).toBe(403);
    });

    it('the free period over: without a card everything stops, with a card nothing does', async () => {
      const [withoutCard, withCard] = [await fx.professional(category), await fx.professional(category)];
      const directs = [await sendDirect(withoutCard), await sendDirect(withCard)];
      const open = await flow.openOrder(client, category, addressId);
      const over = { status: 'TRIAL' as const, trialEndsAt: new Date(Date.now() - 60_000) };
      await setRow(withoutCard, over);
      await setRow(withCard, { ...over, billingMethod: 'CARD', asaasSubscriptionId: `sub_${withCard}`, nextChargeAt: new Date() });

      expect(await me(withoutCard)).toMatchObject({ working: false, subscriptionStatus: 'TRIAL' });
      for (const id of [open.id, directs[0].body.id]) expect((await quoteOn(withoutCard, id)).status).toBe(403);
      expect((await sendDirect(withoutCard)).status).toBe(400);

      expect(await me(withCard)).toMatchObject({ working: true });
      for (const id of [open.id, directs[1].body.id]) expect((await quoteOn(withCard, id)).status).toBe(201);
    });
  });

  it('is warned 3 days before the last day, and on no other day', async () => {
    // The last day is the one before `accessUntil`.
    const pros = await Promise.all([3, 4, 5].map((days) => cancelledPro(days)));
    await t.app.get(SubscriptionsService).processAccessEndWarnings();
    const [before, warned, after] = await Promise.all(pros.map((userId) => t.prisma.notification.findMany({ where: { userId } })));
    expect([before, after]).toEqual([[], []]);
    const [, month, day] = toAsaasDate(inDays(3)).split('-');
    expect(warned).toMatchObject([{ title: 'Sua assinatura acaba em 3 dias', data: { type: 'subscription.access_ending' } }]);
    expect(warned[0].body).toContain(`até ${day}/${month}`);
  });
});
