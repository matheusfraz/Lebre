import { ADMIN_CLAIMS, createTestApp, type TestApp } from '../support/app';
import { CITIES, Fixtures, Flow } from '../support/fixtures';

/**
 * The "⋯" menu of a profile: a block works both ways (no messages, orders or quotes between the two, each
 * leaves the other's search, favorites and open orders) without telling the blocked person; booked services
 * and the chat history stay. A report goes to the admin panel and can block at the same time.
 */
describe('Block and report', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });

  afterAll(() => t.close());

  const search = async (viewer: string, categoryId: string) =>
    ((await (await t.as(viewer)).get('/professionals').query({ categoryId, cityId: CITIES.Leopoldina.id })).body as { id: string }[]).map(
      (p) => p.id,
    );

  it('the client blocks a professional: quote withdrawn, order gone from their list, no contact either way', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Profissional');
    const order = await flow.openOrder(client, category, address);
    await flow.quote(pro, order.id);
    expect((await (await t.as(client)).put(`/professionals/${pro}/favorite`)).status).toBe(200);
    const chat = (await (await t.as(client)).post('/conversations').send({ professionalId: pro })).body as { id: string };
    const before = new Date();

    const res = await (await t.as(client)).put(`/users/${pro}/block`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ blocked: true, bookedServices: 0 });

    // The quote is withdrawn without a note in the chat or a notification, and the order is open again.
    expect((await t.prisma.quote.findFirstOrThrow({ where: { orderId: order.id, professionalId: pro } })).status).toBe('WITHDRAWN');
    expect((await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('OPEN');
    expect(await t.prisma.message.count({ where: { conversationId: chat.id, createdAt: { gte: before } } })).toBe(0);
    expect(await t.prisma.notification.count({ where: { userId: pro, createdAt: { gte: before } } })).toBe(0);

    // Gone from the professional's orders, and from the client's search and favorites.
    const available = (await (await t.as(pro)).get('/orders/available')).body as { id: string }[];
    expect(available.map((o) => o.id)).not.toContain(order.id);
    expect(await search(client, category)).not.toContain(pro);
    expect((await (await t.as(client)).get('/professionals/favorites')).body).toEqual([]);

    // No messages either way; only the one who blocked is told it was them.
    expect((await (await t.as(client)).post(`/conversations/${chat.id}/messages`).send({ text: 'Oi' })).status).toBe(403);
    expect((await (await t.as(pro)).post(`/conversations/${chat.id}/messages`).send({ text: 'Oi' })).status).toBe(403);
    expect((await (await t.as(client)).post('/conversations').send({ professionalId: pro })).status).toBe(403);
    type Summary = { id: string; blocked: boolean; blockedByMe: boolean };
    const mine = ((await (await t.as(client)).get('/conversations')).body as Summary[]).find((c) => c.id === chat.id);
    expect(mine).toMatchObject({ blocked: true, blockedByMe: true });
    const theirs = ((await (await t.as(pro)).get('/conversations')).body as Summary[]).find((c) => c.id === chat.id);
    expect(theirs).toMatchObject({ blocked: true, blockedByMe: false });

    // No direct order and no favorite; the blocker still opens the profile, the blocked one does not.
    const direct = await (await t.as(client)).post('/orders').send({
      type: 'DIRECT',
      targetProfessionalId: pro,
      categoryId: category,
      addressId: address,
      description: 'Trocar a resistência do chuveiro.',
      urgency: 'WITHIN_7D',
    });
    expect(direct.status).toBe(403);
    expect((await (await t.as(client)).put(`/professionals/${pro}/favorite`)).status).toBe(403);
    const profile = await (await t.as(client)).get(`/professionals/${pro}`);
    expect(profile.status).toBe(200);
    expect(profile.body.blockedByMe).toBe(true);
    expect((await (await t.as(pro)).get(`/users/${client}/profile`)).status).toBe(404);

    // A new open order does not reach the blocked professional.
    const next = await flow.openOrder(client, category, address);
    expect(await t.prisma.orderVisibility.count({ where: { orderId: next.id, professionalId: pro } })).toBe(0);

    // Listed in Usuários bloqueados; unblocking allows contact again, and the favorite comes back.
    const blocks = (await (await t.as(client)).get('/users/me/blocks')).body as { id: string }[];
    expect(blocks.map((b) => b.id)).toEqual([pro]);
    expect((await (await t.as(client)).delete(`/users/${pro}/block`)).body).toEqual({ blocked: false });
    expect(await search(client, category)).toContain(pro);
    expect(((await (await t.as(client)).get('/professionals/favorites')).body as { id: string }[]).map((f) => f.id)).toEqual([pro]);
    expect((await (await t.as(pro)).post(`/conversations/${chat.id}/messages`).send({ text: 'Oi' })).status).toBe(201);
  });

  it('the professional blocks a client: their waiting direct order stops waiting, no quotes on their orders', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Profissional');
    const direct = await (await t.as(client)).post('/orders').send({
      type: 'DIRECT',
      targetProfessionalId: pro,
      categoryId: category,
      addressId: address,
      description: 'Pintar a parede da sala de branco.',
      urgency: 'WITHIN_7D',
    });
    expect(direct.status).toBe(201);
    const open = await flow.openOrder(client, category, address);

    expect((await (await t.as(pro)).put(`/users/${client}/block`)).status).toBe(200);

    // Like a refusal without a reason: the client can open it to everyone or cancel. Nothing says "blocked".
    const refused = await t.prisma.order.findUniqueOrThrow({ where: { id: direct.body.id } });
    expect(refused).toMatchObject({ status: 'EXPIRED', declineReason: null });
    expect(refused.declinedAt).not.toBeNull();
    const notice = await t.prisma.notification.findFirstOrThrow({
      where: { userId: client, title: 'O profissional não pode atender este pedido' },
    });
    expect(`${notice.title} ${notice.body}`).not.toMatch(/bloque/i);

    // The open order left the professional's list and cannot be quoted; the client cannot find them either.
    expect(await t.prisma.orderVisibility.count({ where: { orderId: open.id, professionalId: pro } })).toBe(0);
    const quote = await (
      await t.as(pro)
    )
      .post(`/orders/${open.id}/quotes`)
      .send({ amountCents: 10_000, message: 'Faço', proposedStartDate: new Date(Date.now() + 2 * 86_400_000).toISOString() });
    expect(quote.status).toBe(403);
    expect(await search(client, category)).not.toContain(pro);
    expect((await (await t.as(client)).get(`/professionals/${pro}`)).status).toBe(404);
  });

  it('a blocked professional disappears for the client: quotes on the order and reviews on other profiles', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Bloqueado');
    const other = await fx.professional(category, 'Outro');

    // The professional to be blocked also hired and reviewed the other one.
    const { booking } = await flow.booking(pro, other, category, await fx.address(pro));
    await flow.complete(pro, other, booking.id);
    expect((await (await t.as(pro)).post(`/bookings/${booking.id}/reviews`).send({ stars: 5, comment: 'Ótimo' })).status).toBe(201);
    expect((await (await t.as(other)).post(`/bookings/${booking.id}/reviews`).send({ stars: 5 })).status).toBe(201);

    const order = await flow.openOrder(client, category, address);
    await flow.quote(pro, order.id);
    await flow.quote(other, order.id);
    const quoters = async () =>
      ((await (await t.as(client)).get(`/orders/${order.id}/quotes`)).body as { professionalId: string }[]).map((q) => q.professionalId);
    const reviewers = async (viewer: string) =>
      ((await (await t.as(viewer)).get(`/professionals/${other}`)).body.reviews as { author: { id: string } }[]).map((r) => r.author.id);
    expect((await quoters()).sort()).toEqual([pro, other].sort());
    expect(await reviewers(client)).toEqual([pro]);

    expect((await (await t.as(client)).put(`/users/${pro}/block`)).status).toBe(200);
    expect(await quoters()).toEqual([other]);
    expect(await reviewers(client)).toEqual([]);
    // Nothing changes for everyone else.
    expect(await reviewers(await fx.user())).toEqual([pro]);
  });

  it('a booked service is not cancelled by a block; the answer says how many are still booked', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Profissional');
    const { booking } = await flow.booking(client, pro, category, address);

    const res = await (await t.as(client)).put(`/users/${pro}/block`);
    expect(res.body).toEqual({ blocked: true, bookedServices: 1 });
    // The hired professional's quote stays on the order.
    expect((await (await t.as(client)).get(`/orders/${booking.orderId}/quotes`)).body).toHaveLength(1);
    expect((await t.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('SCHEDULED');
  });

  it('a report reaches the admin panel with its reason and text, and can block at the same time', async () => {
    const author = await fx.user('Cliente');
    const target = await fx.user('Golpista');
    const admin = await fx.admin();

    expect((await (await t.as(author)).post(`/users/${target}/reports`).send({ reason: 'MEANIE' })).status).toBe(400);
    expect((await (await t.as(author)).post(`/users/${author}/reports`).send({ reason: 'SPAM' })).status).toBe(400);

    const res = await (
      await t.as(author)
    )
      .post(`/users/${target}/reports`)
      .send({ reason: 'SCAM', details: '  Pediu pagamento adiantado por Pix.  ', block: true });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ blocked: true, bookedServices: 0, report: { reason: 'SCAM', status: 'OPEN' } });
    expect(await t.prisma.block.count({ where: { blockerId: author, blockedId: target } })).toBe(1);

    const reports = (await (await t.as(admin, ADMIN_CLAIMS)).get('/admin/reports')).body as {
      targetId: string;
      reason: string;
      details: string | null;
    }[];
    expect(reports.find((r) => r.targetId === target)).toMatchObject({ reason: 'SCAM', details: 'Pediu pagamento adiantado por Pix.' });

    // Without the box checked, nothing is blocked.
    const other = await fx.user('Outro');
    expect((await (await t.as(author)).post(`/users/${other}/reports`).send({ reason: 'OTHER' })).body.blocked).toBe(false);
    expect(await t.prisma.block.count({ where: { blockerId: author, blockedId: other } })).toBe(0);
  });
});
