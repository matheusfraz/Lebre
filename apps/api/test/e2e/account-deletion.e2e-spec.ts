import { SupabaseAuthAdminService } from '../../src/integrations/supabase/supabase-auth-admin.service';
import { createTestApp, type TestApp } from '../support/app';
import type { FakeAuthAdminService } from '../support/fake-auth-admin';
import { Fixtures, Flow, testPhone } from '../support/fixtures';

/**
 * Perfil > Conta > Excluir conta: personal data and the sign-in are erased; what the other side of a
 * service also owns (orders, chats, reviews) stays, without name or photo. Refused while a service is booked.
 */
describe('Account deletion', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;
  let authAdmin: FakeAuthAdminService;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
    authAdmin = t.app.get<SupabaseAuthAdminService, FakeAuthAdminService>(SupabaseAuthAdminService);
  });

  afterAll(() => t.close());

  async function chat(clientId: string, proId: string) {
    const conversation = await t.prisma.conversation.findUniqueOrThrow({
      where: { clientId_professionalId: { clientId, professionalId: proId } },
    });
    return t.prisma.message.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: 'asc' } });
  }

  it('a client: personal data and sign-in erased, open orders cancelled, history kept without the name', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const usedAddress = await fx.address(client, 'Rua das Flores, 120');
    const unusedAddress = await fx.address(client, 'Rua Sem Pedido, 5');
    await t.prisma.user.update({
      where: { id: client },
      data: { email: 'cliente@example.com', phone: testPhone(), photoPath: `profiles/${client}/x.jpg` },
    });
    const pro = await fx.professional(category, 'Profissional');

    // A finished service with reviews from both sides, and an open order with a quote.
    const { booking } = await flow.booking(client, pro, category, usedAddress);
    await flow.complete(client, pro, booking.id);
    expect((await (await t.as(client)).post(`/bookings/${booking.id}/reviews`).send({ stars: 5, comment: 'Ótimo' })).status).toBe(201);
    expect((await (await t.as(pro)).post(`/bookings/${booking.id}/reviews`).send({ stars: 5 })).status).toBe(201);
    const open = await flow.openOrder(client, category, usedAddress);
    await flow.quote(pro, open.id);

    const res = await (await t.as(client)).delete('/users/me');
    expect(res.status).toBe(204);

    const user = await t.prisma.user.findUniqueOrThrow({ where: { id: client } });
    expect(user).toMatchObject({ name: null, email: null, phone: null, photoPath: null });
    expect(user.deletedAt).not.toBeNull();
    expect(authAdmin.deleted).toContain(client);

    // The token still valid at Supabase is refused, and a new sign-up with the same e-mail is a new account.
    // The code tells the app to sign out: any other 401 may be a passing failure.
    const refused = await (await t.as(client)).get('/users/me');
    expect([refused.status, refused.body.code]).toEqual([401, 'account_deleted']);

    // The address an order used keeps only the neighborhood and city; the other one is gone.
    expect(await t.prisma.address.findUnique({ where: { id: unusedAddress } })).toBeNull();
    const kept = await t.prisma.address.findUniqueOrThrow({ where: { id: usedAddress } });
    expect(kept).toMatchObject({ text: 'Endereço removido', complement: null, zipCode: null, neighborhood: 'Centro', city: 'Leopoldina' });
    expect(kept.latitude).toBe(Math.round(kept.latitude * 100) / 100);

    // The open order was cancelled and the professional reads why in the chat.
    expect(await t.prisma.order.findUniqueOrThrow({ where: { id: open.id } })).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'Conta excluída',
    });
    expect((await chat(client, pro)).at(-1)).toMatchObject({
      event: 'ORDER_CANCELLED',
      text: 'Pedido cancelado: o cliente excluiu a conta.',
    });

    // The professional keeps the review, now without a name, and cannot message the deleted account.
    const profile = await (await t.as(await fx.user())).get(`/professionals/${pro}`);
    expect(profile.body.reviews[0].author).toMatchObject({ id: client, name: null, photoUrl: null });
    const conversation = await t.prisma.conversation.findUniqueOrThrow({
      where: { clientId_professionalId: { clientId: client, professionalId: pro } },
    });
    expect((await (await t.as(pro)).post(`/conversations/${conversation.id}/messages`).send({ text: 'Oi?' })).status).toBe(409);
  });

  it('a professional: quotes withdrawn, waiting direct orders refused, profile out of search, CPF erased', async () => {
    const category = await fx.category();
    const pro = await fx.professional(category, 'Profissional');
    await t.prisma.professionalProfile.update({
      where: { userId: pro },
      data: { cpfHash: `hash-${pro}`, cpfEncrypted: 'x', description: 'Faço tudo' },
    });
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const quoted = await flow.openOrder(client, category, address);
    await flow.quote(pro, quoted.id);
    const direct = await (await t.as(client)).post('/orders').send({
      type: 'DIRECT',
      targetProfessionalId: pro,
      categoryId: category,
      addressId: address,
      description: 'Pintar a parede da sala de branco gelo.',
    });
    expect(direct.status).toBe(201);

    expect((await (await t.as(pro)).delete('/users/me')).status).toBe(204);

    expect((await t.prisma.quote.findFirstOrThrow({ where: { orderId: quoted.id, professionalId: pro } })).status).toBe('WITHDRAWN');
    expect((await t.prisma.order.findUniqueOrThrow({ where: { id: quoted.id } })).status).toBe('OPEN');
    const refused = await t.prisma.order.findUniqueOrThrow({ where: { id: direct.body.id } });
    expect(refused).toMatchObject({ status: 'EXPIRED', declineReason: 'O profissional excluiu a conta.' });
    expect(refused.declinedAt).not.toBeNull();

    const profile = await t.prisma.professionalProfile.findUniqueOrThrow({
      where: { userId: pro },
      include: { categories: true, subscription: true },
      omit: { cpfHash: false, cpfEncrypted: false },
    });
    expect(profile).toMatchObject({ status: 'SUSPENDED', cpfHash: null, cpfEncrypted: null, description: null, categories: [] });
    expect(profile.subscription?.status).toBe('CANCELLED');
    expect((await (await t.as(client)).get(`/professionals/${pro}`)).status).toBe(404);
  });

  it('how the other side sees a deleted account: marked everywhere, no name in the notes, no new review', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Profissional');
    const clientFirst = (await t.prisma.user.findUniqueOrThrow({ where: { id: client } })).name!.split(' ')[0];

    // A finished service the professional has not reviewed yet, and a quote the client rejected (a note with the name).
    const { booking } = await flow.booking(client, pro, category, address);
    await flow.complete(client, pro, booking.id);
    const other = await flow.openOrder(client, category, address);
    const quote = await flow.quote(pro, other.id);
    expect((await (await t.as(client)).post(`/quotes/${quote.id}/reject`)).status).toBe(201);
    const rejected = (await chat(client, pro)).find((m) => m.event === 'QUOTE_REJECTED')!;
    expect(rejected.text).toBe(`${clientFirst} recusou o orçamento.`);

    expect((await (await t.as(client)).delete('/users/me')).status).toBe(204);

    const proAgent = await t.as(pro);
    const conversations = await proAgent.get('/conversations');
    const withClient = conversations.body.find((c: { clientId: string }) => c.clientId === client);
    expect(withClient.client).toMatchObject({ name: null, photoUrl: null });
    expect(withClient.client.deletedAt).not.toBeNull();

    const detail = await proAgent.get(`/bookings/${booking.id}`);
    expect(detail.body.client).toMatchObject({ name: null, phone: null });
    expect(detail.body.client.deletedAt).not.toBeNull();

    const sent = await proAgent.get('/quotes/mine');
    expect(sent.status).toBe(200);
    expect(sent.body.find((q: { id: string }) => q.id === quote.id).order.client.deletedAt).not.toBeNull();

    // The note keeps what happened, without the name.
    expect((await t.prisma.message.findUniqueOrThrow({ where: { id: rejected.id } })).text).toBe('Usuário recusou o orçamento.');

    // Nobody rates a deleted account.
    expect((await proAgent.post(`/bookings/${booking.id}/reviews`).send({ stars: 3 })).status).toBe(409);
  });

  it('is refused while a service is booked, and nothing changes', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Profissional');
    await flow.booking(client, pro, category, address);

    for (const id of [client, pro]) {
      expect((await (await t.as(id)).delete('/users/me')).status).toBe(409);
      expect((await t.prisma.user.findUniqueOrThrow({ where: { id } })).deletedAt).toBeNull();
    }
  });

  it('when the sign-in cannot be deleted, nothing is deleted and the person can try again', async () => {
    const client = await fx.user('Cliente');
    await fx.address(client);
    authAdmin.failNext = true;
    expect((await (await t.as(client)).delete('/users/me')).status).toBe(500);
    expect(await t.prisma.user.findUniqueOrThrow({ where: { id: client } })).toMatchObject({ deletedAt: null });
    expect(await t.prisma.address.count({ where: { userId: client } })).toBe(1);

    expect((await (await t.as(client)).delete('/users/me')).status).toBe(204);
  });
});
