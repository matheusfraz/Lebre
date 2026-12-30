import { AdminService } from '../../src/modules/admin/admin.service';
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
      .send({ amountCents: 10_000, message: 'Faço', starts: [new Date(Date.now() + 2 * 86_400_000).toISOString()] });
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

  it('one open report at a time against the same person: more goes into it, and closing it allows a new one', async () => {
    const author = await fx.user('Cliente');
    const target = await fx.user('Golpista');
    const agent = await t.as(author);
    const adminAgent = await t.as(await fx.admin(), ADMIN_CLAIMS);
    const upload = async (as = agent) => (await as.post('/users/me/report-photos/upload-url')).body.path as string;
    const report = () => agent.post(`/users/${target}/reports`).send({ reason: 'SCAM', details: 'Pediu Pix', photoPaths: [] });
    type Mine = { id: string; status: string; photoCount: number; additions: object[] };
    const mine = async () => (await agent.get('/users/me/reports')).body as Mine[];

    // Two quick taps open only one.
    const both = await Promise.all([report(), report()]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(both.find((r) => r.status === 409)!.body.code).toBe('report_open');
    const id = both.find((r) => r.status === 201)!.body.report.id as string;
    // Someone else, and against someone else, is another report.
    const other = await t.as(await fx.user('Outra cliente'));
    expect((await other.post(`/users/${target}/reports`).send({ reason: 'SPAM' })).status).toBe(201);
    expect((await agent.post(`/users/${await fx.user('Outro')}/reports`).send({ reason: 'SPAM' })).status).toBe(201);

    // Adding: text, images or both, only by the author, and 3 images in total.
    const add = (body: object, as = agent) => as.post(`/users/me/reports/${id}/additions`).send(body);
    expect((await add({ details: '   ' })).status).toBe(400);
    expect((await add({ details: 'Eu' }, other)).status).toBe(404);
    expect((await add({ photoPaths: [await upload(other)] })).status).toBe(400);
    expect((await add({ details: ' Mandou outra chave ', photoPaths: [await upload(), await upload()] })).status).toBe(201);
    expect((await add({ photoPaths: [await upload(), await upload()] })).status).toBe(400);
    const last = await Promise.all([add({ photoPaths: [await upload()] }), add({ photoPaths: [await upload()] })]);
    expect(last.map((r) => r.status).sort()).toEqual([201, 400]);
    const open = (await mine()).find((r) => r.id === id)!;
    expect(open).toMatchObject({ status: 'OPEN', photoCount: 3, target: { id: target, name: expect.stringContaining('Golpista') } });
    expect(open.additions).toMatchObject([
      { details: 'Mandou outra chave', photoCount: 2 },
      { details: null, photoCount: 1 },
    ]);
    expect(((await other.get('/users/me/reports')).body as Mine[]).some((r) => r.id === id)).toBe(false);

    // One case for the admin, with everything in it.
    type Row = { id: string; targetId: string; photoCount: number; additions: object[]; reportedByPeople: number };
    const rows = ((await adminAgent.get('/admin/reports')).body as Row[]).filter((r) => r.targetId === target);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.id === id)).toMatchObject({ photoCount: 3, reportedByPeople: 2, additions: [{ photoCount: 2 }, {}] });
    expect((await adminAgent.get(`/admin/reports/${id}/photos`)).body.urls).toHaveLength(3);

    // Closed: the author sees only that it was analyzed, adds nothing more and can report again.
    await adminAgent.patch(`/admin/reports/${id}`).send({ status: 'DISMISSED', note: 'Sem provas' });
    const closed = (await mine()).find((r) => r.id === id)!;
    expect(closed.status).toBe('CLOSED');
    expect(JSON.stringify(closed)).not.toMatch(/DISMISSED|Sem provas|reports\//);
    const late = await add({ details: 'Mais' });
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('report_closed');
    expect((await report()).status).toBe(201);

    // The same person twice still counts once.
    const again = ((await adminAgent.get('/admin/reports')).body as Row[]).find((r) => r.targetId === target);
    expect(again?.reportedByPeople).toBe(2);
    expect((await adminAgent.get(`/admin/users/${target}`)).body.reportedByPeople).toBe(2);
  });

  it('a report takes up to 3 images, only of its author, opened only by the admin and deleted 30 days after closing', async () => {
    const author = await fx.user('Cliente');
    const target = await fx.user('Golpista');
    const agent = await t.as(author);
    const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
    const upload = async (as: string) =>
      (await (await t.as(as)).post('/users/me/report-photos/upload-url')).body as { path: string; uploadUrl: string };
    const report = (photoPaths: unknown) => agent.post(`/users/${target}/reports`).send({ reason: 'SCAM', photoPaths });

    const files = [await upload(author), await upload(author), await upload(author), await upload(author)];
    expect(files.every((f) => f.path.startsWith(`reports/${author}/`) && f.uploadUrl.includes('/private/'))).toBe(true);
    const paths = files.map((f) => f.path);

    expect((await report(paths)).status).toBe(400); // four
    expect((await report([paths[0], paths[0]])).status).toBe(400);
    expect((await report([(await upload(target)).path])).status).toBe(400); // someone else's
    expect((await report([`reports/${author}/../${target}/x.jpg`])).status).toBe(400);
    expect((await report([`verifications/${author}/x/selfie.jpg`])).status).toBe(400);
    const sent = await report(paths.slice(0, 3));
    expect(sent.status).toBe(201);
    expect(JSON.stringify(sent.body)).not.toContain('reports/');
    const id = sent.body.report.id as string;

    // The list says how many, never where they are; opening them is written to the history.
    type Row = { id: string; photoCount: number; photosDeletedAt: string | null };
    const list = await admin.get('/admin/reports');
    expect((list.body as Row[]).find((r) => r.id === id)).toMatchObject({ photoCount: 3, photosDeletedAt: null });
    expect(JSON.stringify(list.body)).not.toContain(paths[0]);
    expect((await agent.get(`/admin/reports/${id}/photos`)).status).toBe(403);
    const opened = await admin.get(`/admin/reports/${id}/photos`);
    expect((opened.body.urls as string[]).map((u) => u.split('/download/')[1])).toEqual(paths.slice(0, 3));
    expect((await admin.get('/admin/actions')).body[0]).toMatchObject({ action: 'report.photos_opened', targetId: id, subjectId: target });

    // Kept while open and for 30 days after closing.
    const service = t.app.get(AdminService);
    const closed = await admin.patch(`/admin/reports/${id}`).send({ status: 'REVIEWED' });
    expect(closed.status).toBe(200);
    expect(JSON.stringify(closed.body)).not.toContain(paths[0]);
    await service.purgeClosedReportPhotos();
    expect((await admin.get(`/admin/reports/${id}/photos`)).status).toBe(200);
    await t.prisma.report.update({ where: { id }, data: { reviewedAt: new Date(Date.now() - 31 * 86_400_000) } });
    await service.purgeClosedReportPhotos();
    expect((await admin.get(`/admin/reports/${id}/photos`)).status).toBe(400);
    const after = ((await admin.get('/admin/reports').query({ status: 'CLOSED' })).body as Row[]).find((r) => r.id === id);
    expect(after?.photoCount).toBe(0);
    expect(after?.photosDeletedAt).not.toBeNull();
  });
});
