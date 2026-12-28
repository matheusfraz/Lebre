import { randomUUID } from 'node:crypto';
import { ExpoPushService } from '../../src/integrations/expo-push/expo-push.service';
import { NotificationsService } from '../../src/modules/notifications/notifications.service';
import { createTestApp, type TestApp } from '../support/app';
import type { FakeExpoPushService } from '../support/fake-expo-push';
import { buildCast } from '../support/scenario';

/** What rings the phone, for whom, and that it does not wait for the minute job. */
describe('Push notifications', () => {
  let t: TestApp;
  let push: FakeExpoPushService;
  let cast: Awaited<ReturnType<typeof buildCast>>;

  beforeAll(async () => {
    t = await createTestApp();
    push = t.app.get<ExpoPushService, FakeExpoPushService>(ExpoPushService);
  });
  beforeEach(async () => {
    cast = await buildCast(t);
  });
  afterAll(() => t.close());

  async function phone(userId: string): Promise<string> {
    const pushToken = `ExponentPushToken[${randomUUID()}]`;
    const res = await (await t.as(userId)).post('/users/me/devices').send({ pushToken, platform: 'android' });
    expect(res.status).toBe(201);
    return pushToken;
  }

  /** Waits for the send started by the request (the minute job is off in tests). */
  async function rings(token: string, count = 1) {
    for (let i = 0; i < 100 && push.to(token).length < count; i++) await new Promise((r) => setTimeout(r, 20));
    expect(push.to(token)).toHaveLength(count);
    return push.to(token);
  }

  /** Everything queued so far was sent. */
  const settle = () => t.app.get(NotificationsService).processQueue();

  async function chat(clientId: string, professionalId: string): Promise<string> {
    const res = await (await t.as(clientId)).post('/conversations').send({ professionalId });
    expect(res.status).toBe(201);
    return (res.body as { id: string }).id;
  }

  async function say(from: string, conversationId: string, text: string) {
    return (await t.as(from)).post(`/conversations/${conversationId}/messages`).send({ text });
  }

  it('a chat message rings only the other person, with sound and the name of who wrote', async () => {
    const [ownerPhone, proPhone] = [await phone(cast.owner), await phone(cast.pro)];
    const id = await chat(cast.owner, cast.pro);
    expect((await say(cast.owner, id, 'Oi, pode vir amanhã?')).status).toBe(201);

    const [message] = await rings(proPhone);
    const { name } = await t.prisma.user.findUniqueOrThrow({ where: { id: cast.owner } });
    expect(message).toMatchObject({
      title: name,
      body: 'Oi, pode vir amanhã?',
      sound: 'default',
      priority: 'high',
      channelId: 'default',
      data: { type: 'message.created', conversationId: id },
    });
    await settle();
    expect(push.to(ownerPhone)).toHaveLength(0);
    expect(push.to(proPhone)).toHaveLength(1);
  });

  it('messages sent at the same time each ring once', async () => {
    const proPhone = await phone(cast.pro);
    const id = await chat(cast.owner, cast.pro);
    await Promise.all(['um', 'dois', 'três', 'quatro', 'cinco'].map((text) => say(cast.owner, id, text)));
    await rings(proPhone, 5);
    await settle();
    expect(new Set(push.to(proPhone).map((m) => m.body)).size).toBe(5);
    expect(push.to(proPhone)).toHaveLength(5);
  });

  it('a direct order rings only the chosen professional', async () => {
    const [proPhone, rivalPhone] = [await phone(cast.pro), await phone(cast.rivalPro)];
    const res = await (await t.as(cast.owner)).post('/orders').send({
      type: 'DIRECT',
      targetProfessionalId: cast.pro,
      categoryId: cast.category,
      addressId: cast.ownerAddress,
      description: 'Trocar o chuveiro do banheiro, parou de esquentar.',
    });
    expect(res.status).toBe(201);
    const [message] = await rings(proPhone);
    expect(message.data).toMatchObject({ type: 'order.direct', orderId: (res.body as { id: string }).id });
    await settle();
    expect(push.to(rivalPhone)).toHaveLength(0);
  });

  it('an open order rings the professionals of its category and city, not blocked nor unverified ones', async () => {
    const { fx } = cast;
    const unverified = await fx.professional(cast.category, 'Sem verificação');
    await t.prisma.professionalProfile.update({ where: { userId: unverified }, data: { verifiedAt: null } });
    const blocked = await fx.professional(cast.category, 'Bloqueado');
    await t.prisma.block.create({ data: { blockerId: cast.owner, blockedId: blocked } });
    const elsewhere = await fx.professional(cast.category, 'Outra cidade', 'Juiz de Fora');

    const reached = [await phone(cast.pro), await phone(cast.rivalPro)];
    const silent = await Promise.all([cast.outsiderPro, cast.owner, unverified, blocked, elsewhere].map(phone));
    const order = await cast.flow.openOrder(cast.owner, cast.category, cast.ownerAddress);

    for (const token of reached) expect((await rings(token))[0].data).toMatchObject({ type: 'order.available', orderId: order.id });
    await settle();
    for (const token of silent) expect(push.to(token)).toHaveLength(0);
  });

  describe('the client cancels an order', () => {
    const cancelled = (token: string) => push.to(token).filter((m) => m.data?.type === 'order.cancelled');

    async function directOrder(): Promise<string> {
      const res = await (await t.as(cast.owner)).post('/orders').send({
        type: 'DIRECT',
        targetProfessionalId: cast.pro,
        categoryId: cast.category,
        addressId: cast.ownerAddress,
        description: 'Trocar o chuveiro do banheiro, parou de esquentar.',
      });
      expect(res.status).toBe(201);
      return (res.body as { id: string }).id;
    }

    async function cancel(orderId: string, reason?: string) {
      const res = await (await t.as(cast.owner)).post(`/orders/${orderId}/cancel`).send({ reason });
      expect(res.status).toBe(201);
      expect(res.body).not.toHaveProperty('category');
    }

    it('rings once for who sent a quote, with the reason, and not for who only saw the order', async () => {
      const [proPhone, rivalPhone, ownerPhone] = [await phone(cast.pro), await phone(cast.rivalPro), await phone(cast.owner)];
      const order = await cast.flow.openOrder(cast.owner, cast.category, cast.ownerAddress);
      await cast.flow.quote(cast.pro, order.id);
      await cancel(order.id, 'Resolvi de outro jeito');
      await rings(proPhone, 2);
      await settle();
      expect(cancelled(proPhone)).toEqual([
        expect.objectContaining({
          sound: 'default',
          body: expect.stringContaining('Motivo: Resolvi de outro jeito') as string,
          data: { type: 'order.cancelled', orderId: order.id },
        }),
      ]);
      expect(cancelled(rivalPhone)).toHaveLength(0);
      expect(cancelled(ownerPhone)).toHaveLength(0);
    });

    it('rings for the professional of a direct order, before and after the quote', async () => {
      const proPhone = await phone(cast.pro);
      const waiting = await directOrder();
      await cancel(waiting);
      const quoted = await directOrder();
      await cast.flow.quote(cast.pro, quoted);
      await cancel(quoted);
      await rings(proPhone, 4);
      await settle();
      expect(cancelled(proPhone).map((m) => m.data?.orderId)).toEqual([waiting, quoted]);
    });

    it('does not ring for a professional who had already refused it', async () => {
      const proPhone = await phone(cast.pro);
      const order = await directOrder();
      const refused = await (await t.as(cast.pro)).post(`/orders/${order}/decline`).send({ reason: 'Estou viajando' });
      expect(refused.status).toBe(201);
      await cancel(order);
      await settle();
      expect(cancelled(proPhone)).toHaveLength(0);
    });
  });

  it('a phone that signed out stops ringing', async () => {
    const proPhone = await phone(cast.pro);
    expect((await (await t.as(cast.pro)).delete(`/users/me/devices/${encodeURIComponent(proPhone)}`)).status).toBe(204);
    await say(cast.owner, await chat(cast.owner, cast.pro), 'Oi');
    await settle();
    expect(push.to(proPhone)).toHaveLength(0);
  });

  it('a dead phone is removed and does not make the other one ring twice', async () => {
    const [dead, alive] = [await phone(cast.pro), await phone(cast.pro)];
    push.errors.set(dead, 'DeviceNotRegistered');
    await say(cast.owner, await chat(cast.owner, cast.pro), 'Oi');
    await rings(alive);
    await settle();
    await settle();
    expect(push.to(alive)).toHaveLength(1);
    expect(await t.prisma.device.findMany({ where: { userId: cast.pro }, select: { pushToken: true } })).toEqual([{ pushToken: alive }]);
  });

  it('a push that failed is tried again by the minute job', async () => {
    const proPhone = await phone(cast.pro);
    push.errors.set(proPhone, 'MessageRateExceeded');
    await say(cast.owner, await chat(cast.owner, cast.pro), 'Oi');
    await settle();
    push.errors.delete(proPhone);
    await settle();
    expect(push.to(proPhone)).toHaveLength(1);
  });
});
