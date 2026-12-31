import { SupabaseStorageService } from '../../src/integrations/supabase/supabase-storage.service';
import { AdminService } from '../../src/modules/admin/admin.service';
import { OrdersService } from '../../src/modules/orders/orders.service';
import { ADMIN_CLAIMS, createTestApp, type TestApp } from '../support/app';
import type { FakeStorageService } from '../support/fake-storage';
import { cpfFrom, Fixtures, Flow, testPhone } from '../support/fixtures';

const HOUR = 3_600_000;

/** Faults found in the review of 30/12/2026 outside the subscription. */
describe('Rules from the review', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });
  afterAll(() => t.close());

  it('an order full at 2 h reaches everyone once a quote is withdrawn', async () => {
    const category = await fx.category();
    const client = await fx.user();
    const pros = [];
    for (let i = 0; i < 11; i++) pros.push(await fx.professional(category));
    const order = await flow.openOrder(client, category, await fx.address(client));
    const seen = async () => (await t.prisma.orderVisibility.findMany({ where: { orderId: order.id } })).map((v) => v.professionalId);
    const first = await seen();
    expect(first).toHaveLength(8);
    const quotes = [];
    for (const pro of first.slice(0, 5)) quotes.push({ pro, ...(await flow.quote(pro, order.id)) });
    await t.prisma.order.update({ where: { id: order.id }, data: { waveStartedAt: new Date(Date.now() - 3 * HOUR) } });

    await t.app.get(OrdersService).processSecondWave();
    expect(await seen()).toHaveLength(8);
    expect((await (await t.as(quotes[0].pro)).post(`/quotes/${quotes[0].id}/withdraw`)).status).toBe(201);
    await t.app.get(OrdersService).processSecondWave();
    expect((await seen()).sort()).toEqual([...pros].sort());
  });

  it('a refused verification frees the CPF for its owner, unless it is already the one billed', async () => {
    const cpf = cpfFrom(716_000_001);
    const submit = async (pro: string, number: string) => {
      const agent = await t.as(pro);
      const urls = (await agent.post('/professionals/me/verification/upload-urls')).body;
      return agent.post('/professionals/me/verification').send({
        cpf: number,
        birthDate: '1990-05-21',
        documentFrontPath: urls.documentFront.path,
        documentBackPath: urls.documentBack.path,
        selfiePath: urls.selfie.path,
      });
    };
    const newPro = async () => {
      const pro = await fx.professional(await fx.category());
      await t.prisma.professionalProfile.update({ where: { userId: pro }, data: { verifiedAt: null } });
      return pro;
    };
    const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
    const refuse = async (id: string) =>
      expect(
        (await admin.post(`/admin/verifications/${id}/review`).send({ decision: 'REJECTED', reason: 'CPF de outra pessoa.' })).status,
      ).toBe(201);

    const [other, owner] = [await newPro(), await newPro()];
    const sent = await submit(other, cpf);
    expect(sent.status).toBe(201);
    expect((await submit(owner, cpf)).body.code).toBe('cpf_in_use');
    await refuse(sent.body.id);
    const mine = await submit(owner, cpf);
    expect(mine.status).toBe(201);

    await t.prisma.subscription.update({ where: { professionalId: owner }, data: { asaasCustomerId: `cus_${owner}` } });
    await refuse(mine.body.id);
    expect((await submit(other, cpf)).body.code).toBe('cpf_in_use');
  });

  it('the name checked with the document stays; before that, and for clients, it changes', async () => {
    const pro = await fx.professional(await fx.category());
    const agent = await t.as(pro);
    const res = await agent.patch('/users/me').send({ name: 'Outro Nome' });
    expect([res.status, res.body.code]).toEqual([409, 'name_locked']);
    const { name } = await t.prisma.user.findUniqueOrThrow({ where: { id: pro } });
    expect((await agent.patch('/users/me').send({ name, phone: testPhone() })).status).toBe(200);
    await t.prisma.professionalProfile.update({ where: { userId: pro }, data: { verifiedAt: null } });
    expect((await agent.patch('/users/me').send({ name: 'Outro Nome' })).status).toBe(200);
    expect((await (await t.as(await fx.user())).patch('/users/me').send({ name: 'Cliente Novo' })).status).toBe(200);
  });

  it('the data export leaves out a review still hidden, as every screen does', async () => {
    const category = await fx.category();
    const [client, pro] = [await fx.user(), await fx.professional(category)];
    const { booking } = await flow.booking(client, pro, category, await fx.address(client));
    await flow.start(pro, booking.id);
    expect((await (await t.as(pro)).post(`/bookings/${booking.id}/done`)).status).toBe(201);
    expect((await (await t.as(pro)).post(`/bookings/${booking.id}/reviews`).send({ stars: 2 })).status).toBe(201);
    const received = async () => (await (await t.as(client)).get('/users/me/export')).body.reviewsReceived;
    expect(await received()).toHaveLength(0);
    expect((await (await t.as(client)).post(`/bookings/${booking.id}/confirm`)).status).toBe(201);
    expect(await received()).toHaveLength(1);
  });

  it('two addresses deleted at once: one always stays', async () => {
    const user = await fx.user();
    const ids = [await fx.address(user), await fx.address(user, 'Rua B, 2')];
    const agent = await t.as(user);
    const statuses = await Promise.all(ids.map(async (id) => (await agent.delete(`/users/me/addresses/${id}`)).status));
    expect(statuses.sort()).toEqual([204, 409]);
    expect(await t.prisma.address.count({ where: { userId: user } })).toBe(1);
  });

  it('the text of a chat photo has the same limit as any other, and leaving takes the photo away', async () => {
    const category = await fx.category();
    const [client, pro] = [await fx.user(), await fx.professional(category)];
    const order = await flow.openOrder(client, category, await fx.address(client));
    await flow.quote(pro, order.id);
    const { id } = await t.prisma.conversation.findFirstOrThrow({ where: { clientId: client, professionalId: pro } });
    const agent = await t.as(client);
    const { path } = (await agent.post(`/conversations/${id}/photos/upload-url`)).body;
    const send = (body: object) => agent.post(`/conversations/${id}/messages`).send(body);
    expect((await send({ photoPath: path, text: 'a'.repeat(2001) })).status).toBe(400);
    expect((await send({ photoPath: path })).status).toBe(201);
    const storage = t.app.get<SupabaseStorageService, FakeStorageService>(SupabaseStorageService);
    storage.files.set(path, new Date());
    expect((await agent.delete('/users/me')).status).toBe(204);
    expect(storage.files.has(path)).toBe(false);
    const left = await t.prisma.message.findFirstOrThrow({ where: { conversationId: id, authorId: client, event: null } });
    expect(left).toMatchObject({ photoPath: null, text: 'Foto removida' });
  });

  it('document photos never sent for review are deleted after two days; the others stay', async () => {
    const storage = t.app.get<SupabaseStorageService, FakeStorageService>(SupabaseStorageService);
    const pro = await fx.professional(await fx.category());
    const upload = (set: string, daysAgo: number) => {
      const files = ['document-front', 'document-back', 'selfie'].map((f) => `verifications/${pro}/${set}/${f}.jpg`);
      for (const f of files) storage.files.set(f, new Date(Date.now() - daysAgo * 24 * HOUR));
      return files;
    };
    const [left, now, sent] = [upload('left', 3), upload('now', 0), upload('sent', 9)];
    await t.prisma.verification.create({
      data: { professionalId: pro, documentFrontPath: sent[0], documentBackPath: sent[1], selfiePath: sent[2] },
    });
    await t.app.get(AdminService).purgeUnsentVerificationFiles();
    expect([left, now, sent].map((files) => files.filter((f) => storage.files.has(f)).length)).toEqual([0, 3, 3]);
  });
});
