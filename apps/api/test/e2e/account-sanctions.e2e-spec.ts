import { AsaasService } from '../../src/integrations/asaas/asaas.service';
import { ProfessionalsService } from '../../src/modules/professionals/professionals.service';
import { RealtimeService } from '../../src/realtime/realtime.service';
import { ADMIN_CLAIMS, createTestApp, type TestApp } from '../support/app';
import type { FakeAsaasService } from '../support/fake-asaas';
import { CITIES, cpfFrom, Fixtures, Flow } from '../support/fixtures';

/**
 * Warnings, suspensions and bans given by the admin. A warning only tells the person. A suspended person enters the
 * app and finishes what is booked, but starts nothing new and leaves the search. A banned one gets nothing but the
 * reason and the support e-mail, and what was booked is cancelled. All of it can be undone and stays in the history.
 */
describe('Warnings, suspensions and bans', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;
  let admin: string;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
    admin = await fx.admin();
  });

  afterAll(() => t.close());

  const adminAgent = () => t.as(admin, ADMIN_CLAIMS);
  const punish = async (userId: string, body: object) => (await adminAgent()).post(`/admin/users/${userId}/sanctions`).send(body);
  const suspend = async (userId: string, days = 7) => {
    const res = await punish(userId, { kind: 'SUSPENSION', days, reason: 'Faltou a três serviços seguidos.' });
    expect(res.status).toBe(201);
    return res.body.sanctions[0].id as string;
  };
  const ban = async (userId: string) => {
    const res = await punish(userId, { kind: 'BAN', reason: 'Ameaçou um cliente.' });
    expect(res.status).toBe(201);
    return res.body.sanctions[0].id as string;
  };
  const lift = async (id: string) => (await adminAgent()).post(`/admin/sanctions/${id}/lift`);
  const me = async (id: string) => (await t.as(id)).get('/users/me');
  const typesFor = async (userId: string) =>
    (await t.prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } })).map(
      (n) => (n.data as { type: string }).type,
    );

  /** A client with an address and a professional of a category only they use. */
  async function pair() {
    const category = await fx.category();
    const pro = await fx.professional(category);
    const client = await fx.user();
    return { category, pro, client, address: await fx.address(client) };
  }

  const search = async (client: string, category: string) =>
    (await (await t.as(client)).get(`/professionals?categoryId=${category}&cityId=${CITIES.Leopoldina.id}`)).body as { id: string }[];

  describe('who can and what is refused', () => {
    it('is only for admins, needs a reason and a known length, and never touches an admin or a deleted account', async () => {
      const person = await fx.user();
      const body = { kind: 'WARNING', reason: 'Trate as pessoas com respeito.' };
      expect((await (await t.as(person)).post(`/admin/users/${person}/sanctions`).send(body)).status).toBe(403);
      expect((await (await t.as(person)).get(`/admin/users/${person}`)).status).toBe(403);
      expect((await punish(person, { kind: 'WARNING', reason: '    ' })).status).toBe(400);
      expect((await punish(person, { kind: 'WARNING' })).status).toBe(400);
      expect((await punish(person, { kind: 'SUSPENSION', reason: body.reason })).status).toBe(400);
      expect((await punish(person, { kind: 'SUSPENSION', days: 400, reason: body.reason })).status).toBe(400);
      expect((await punish(await fx.admin(), body)).status).toBe(400);
      await t.prisma.user.update({ where: { id: person }, data: { deletedAt: new Date() } });
      expect((await punish(person, body)).status).toBe(404);
      expect(await t.prisma.accountSanction.count({ where: { userId: person } })).toBe(0);
    });

    it('does not suspend twice or punish a banned account, and does not undo twice', async () => {
      const person = await fx.user();
      const suspension = await suspend(person);
      expect((await punish(person, { kind: 'SUSPENSION', days: 30, reason: 'De novo.' })).status).toBe(409);
      const banned = await ban(person);
      for (const kind of ['WARNING', 'BAN']) expect((await punish(person, { kind, reason: 'De novo.' })).status).toBe(409);
      // The ban undone, the suspension under it goes on.
      expect((await lift(banned)).body).toMatchObject({ bannedAt: null, suspendedUntil: expect.any(String) });
      expect((await me(person)).body.suspension).toMatchObject({ reason: 'Faltou a três serviços seguidos.' });
      expect((await lift(suspension)).body.suspendedUntil).toBeNull();
      expect((await lift(suspension)).status).toBe(409);
    });
  });

  it('lists who is suspended or banned now apart from what is over, and says on the report what came of it', async () => {
    const [warned, suspended, ended, banned, both, undone, author] = await Promise.all(Array.from({ length: 7 }, () => fx.user()));
    const everyone = [warned, suspended, ended, banned, both, undone];
    const report = await t.prisma.report.create({ data: { authorId: author, targetId: suspended, reason: 'SCAM' } });
    const plain = await t.prisma.report.create({
      data: { authorId: author, targetId: warned, reason: 'SPAM', status: 'REVIEWED', reviewedAt: new Date() },
    });
    const before = (await (await adminAgent()).get('/admin/sanctions')).body;

    await punish(warned, { kind: 'WARNING', reason: 'Trate as pessoas com respeito.' });
    await punish(suspended, { kind: 'SUSPENSION', days: 7, reason: 'Pediu dinheiro adiantado.', reportId: report.id });
    const past = new Date(Date.now() - 1000);
    await t.prisma.accountSanction.update({ where: { id: await suspend(ended) }, data: { endsAt: past } });
    await t.prisma.user.update({ where: { id: ended }, data: { suspendedUntil: past } });
    await ban(banned);
    await suspend(both);
    await ban(both);
    await lift(await ban(undone));

    const shown = async (show: string) => {
      const res = await (await adminAgent()).get(`/admin/sanctions?show=${show}`);
      expect(res.status).toBe(200);
      const items = (res.body.items as { kind: string; user: { id: string } }[]).filter((s) => everyone.includes(s.user.id));
      return items.map((s) => `${everyone.indexOf(s.user.id)} ${s.kind}`).sort();
    };
    expect(await shown('suspended')).toEqual(['1 SUSPENSION']);
    expect(await shown('banned')).toEqual(['3 BAN', '4 BAN']);
    expect(await shown('current')).toEqual(['1 SUSPENSION', '3 BAN', '4 BAN']);
    expect(await shown('history')).toEqual(['0 WARNING', '2 SUSPENSION', '5 BAN']);
    const after = (await (await adminAgent()).get('/admin/sanctions')).body;
    expect([after.suspended - before.suspended, after.banned - before.banned]).toEqual([1, 2]);
    expect((await (await adminAgent()).get('/admin/sanctions?show=all')).status).toBe(400);

    const closed = (await (await adminAgent()).get('/admin/reports?status=CLOSED')).body as { id: string; sanction: unknown }[];
    expect(closed.find((r) => r.id === report.id)?.sanction).toEqual({ kind: 'SUSPENSION', endsAt: expect.any(String), liftedAt: null });
    expect(closed.find((r) => r.id === plain.id)?.sanction).toBeNull();
  });

  it('warning: the person reads it once and nothing else changes', async () => {
    const { category, pro, client } = await pair();
    const res = await punish(pro, { kind: 'WARNING', reason: '  Responda os clientes com respeito.  ' });
    expect(res.body).toMatchObject({ suspendedUntil: null, bannedAt: null });
    expect(await typesFor(pro)).toEqual(['account.warning']);

    const { notices, suspension } = (await me(pro)).body;
    expect(suspension).toBeNull();
    expect(notices).toEqual([expect.objectContaining({ kind: 'WARNING', reason: 'Responda os clientes com respeito.' })]);
    expect((await search(client, category)).map((p) => p.id)).toEqual([pro]);

    // Someone else cannot close it.
    await (await t.as(client)).post(`/users/me/notices/${notices[0].id}/seen`);
    expect((await me(pro)).body.notices).toHaveLength(1);
    expect((await (await t.as(pro)).post(`/users/me/notices/${notices[0].id}/seen`)).status).toBe(204);
    expect((await me(pro)).body.notices).toEqual([]);
  });

  describe('suspension', () => {
    it('lasts until the end of the last day in Brasília and ends by itself', async () => {
      const { category, pro, client, address } = await pair();
      await suspend(pro, 15);
      const { suspension, notices } = (await me(pro)).body;
      const endsAt = new Date(suspension.endsAt);
      expect(endsAt.getUTCHours()).toBe(3); // midnight in Brasília
      const days = (endsAt.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(15);
      expect(days).toBeLessThanOrEqual(16);
      expect(notices).toHaveLength(1);
      expect(await search(client, category)).toEqual([]);

      const past = new Date(Date.now() - 1000);
      await t.prisma.user.update({ where: { id: pro }, data: { suspendedUntil: past } });
      await t.prisma.accountSanction.updateMany({ where: { userId: pro }, data: { endsAt: past } });
      expect((await me(pro)).body).toMatchObject({ suspension: null, notices: [] });
      expect((await search(client, category)).map((p) => p.id)).toEqual([pro]);
      const order = await flow.openOrder(client, category, address);
      expect((await flow.quote(pro, order.id)).status).toBe('SENT');
    });

    it('professional: leaves search, favorites, new orders and direct orders, and what was open is closed', async () => {
      const { category, pro, client, address } = await pair();
      await (await t.as(client)).put(`/professionals/${pro}/favorite`);
      const quoted = await flow.openOrder(client, category, address);
      await flow.quote(pro, quoted.id);
      const other = await fx.user();
      const direct = await (await t.as(other)).post('/orders').send({
        type: 'DIRECT',
        categoryId: category,
        addressId: await fx.address(other),
        targetProfessionalId: pro,
        description: 'Trocar a torneira da cozinha, está pingando.',
      });
      expect(direct.status).toBe(201);

      const id = await suspend(pro);
      expect(await t.prisma.quote.findFirstOrThrow({ where: { orderId: quoted.id } })).toMatchObject({ status: 'WITHDRAWN' });
      expect(await t.prisma.order.findUniqueOrThrow({ where: { id: quoted.id } })).toMatchObject({ status: 'OPEN' });
      expect(await t.prisma.order.findUniqueOrThrow({ where: { id: direct.body.id } })).toMatchObject({ status: 'EXPIRED' });
      expect(await typesFor(other)).toContain('order.direct_declined');
      expect(await search(client, category)).toEqual([]);
      expect((await (await t.as(client)).get('/professionals/favorites')).body).toEqual([]);
      // The profile opens from the chat, and does not say why.
      const profile = await (await t.as(client)).get(`/professionals/${pro}`);
      expect(profile.body.status).toBe('SUSPENDED');
      expect(JSON.stringify(profile.body)).not.toMatch(/suspendedUntil|Faltou/);

      const quote = await (
        await t.as(pro)
      )
        .post(`/orders/${quoted.id}/quotes`)
        .send({ amountCents: 5000, starts: [new Date(Date.now() + 86_400_000)] });
      expect(quote.status).toBe(403);
      expect(quote.body).toMatchObject({
        code: 'account_suspended',
        message: expect.stringMatching(/^Sua conta está suspensa até \d\d\/\d\d\./),
      });
      expect((await (await t.as(pro)).get('/orders/available')).body).toEqual([]);
      const refused = await (await t.as(client)).post('/orders').send({
        type: 'DIRECT',
        categoryId: category,
        addressId: address,
        targetProfessionalId: pro,
        description: 'Trocar a torneira da cozinha, está pingando.',
      });
      expect(refused.status).toBe(400);

      expect((await lift(id)).status).toBe(201);
      expect((await search(client, category)).map((p) => p.id)).toEqual([pro]);
      expect((await typesFor(pro)).slice(-1)).toEqual(['account.restored']);
    });

    it('client: open orders are cancelled, no new ones, and they reopen after it ends', async () => {
      const { category, pro, client, address } = await pair();
      const order = await flow.openOrder(client, category, address);
      const quote = await flow.quote(pro, order.id);
      const id = await suspend(client);

      expect(await t.prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: 'CANCELLED' });
      expect(await typesFor(pro)).toContain('order.cancelled');
      // The professional is not told about the suspension.
      const chat = await t.prisma.message.findMany({ where: { conversation: { clientId: client } } });
      expect(chat.map((m) => m.text).join()).not.toMatch(/suspens|banid/i);
      const agent = await t.as(client);
      const body = { type: 'OPEN', categoryId: category, addressId: address, description: 'Trocar o chuveiro do banheiro, queimou.' };
      expect((await agent.post('/orders').send(body)).body.code).toBe('account_suspended');
      expect((await agent.post(`/orders/${order.id}/reopen`)).body.code).toBe('account_suspended');
      expect((await flow.tryAccept(client, quote.id)).body.code).toBe('account_suspended');
      expect((await agent.post('/conversations').send({ professionalId: pro })).body.code).toBe('account_suspended');
      expect((await agent.delete('/users/me')).body.code).toBe('account_suspended');

      await lift(id);
      expect((await agent.post(`/orders/${order.id}/reopen`)).status).toBe(201);
    });

    it('booked services go on to the end, and the chat is only with who is in them', async () => {
      const { category, pro, client, address } = await pair();
      const { booking } = await flow.booking(client, pro, category, address);
      const stranger = await fx.user();
      const other = (await (await t.as(stranger)).post('/conversations').send({ professionalId: pro })).body;
      await suspend(pro);

      expect(await t.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).toMatchObject({ status: 'SCHEDULED' });
      const chat = await t.prisma.conversation.findFirstOrThrow({ where: { clientId: client, professionalId: pro } });
      const agent = await t.as(pro);
      expect((await agent.post(`/conversations/${chat.id}/messages`).send({ text: 'Chego às 9h.' })).status).toBe(201);
      expect((await agent.post(`/conversations/${other.id}/messages`).send({ text: 'Oi' })).body.code).toBe('account_suspended');
      await flow.complete(client, pro, booking.id);
      const review = await agent.post(`/bookings/${booking.id}/reviews`).send({ stars: 5 });
      expect(review.status).toBe(201);
    });
  });

  describe('ban', () => {
    it('every request answers with the reason and the support e-mail only', async () => {
      const person = await fx.user();
      const id = await ban(person);
      for (const path of ['/users/me', '/orders', '/users/me/export']) {
        const res = await (await t.as(person)).get(path);
        expect(res.status).toBe(403);
        expect(res.body).toMatchObject({ code: 'account_banned', reason: 'Ameaçou um cliente.', supportEmail: 'lebre.support@gmail.com' });
      }
      expect((await lift(id)).status).toBe(201);
      expect((await me(person)).status).toBe(200);
    });

    it('closes open sockets at once, telling the app first', async () => {
      const person = await fx.user();
      const realtime = t.app.get(RealtimeService);
      const events: string[] = [];
      const emit = jest
        .spyOn(realtime, 'emitToUsers')
        .mockImplementation((users, event) => void (users.includes(person) && events.push(event)));
      const close = jest.spyOn(realtime, 'disconnectUser').mockImplementation((id) => void (id === person && events.push('disconnect')));
      await ban(person);
      emit.mockRestore();
      close.mockRestore();
      expect(events).toEqual(['account.updated', 'disconnect']);
    });

    it('professional: services are cancelled without blame, the client reopens the order, the profile is gone', async () => {
      const { category, pro, client, address } = await pair();
      const { booking, order } = await flow.booking(client, pro, category, address);
      const done = await flow.booking(client, pro, category, address).then((b) => b.booking);
      await flow.start(pro, done.id);
      await (await t.as(pro)).post(`/bookings/${done.id}/done`);
      await t.prisma.device.create({ data: { userId: pro, pushToken: `ExponentPushToken[${pro}]`, platform: 'ios' } });

      const id = await ban(pro);
      expect(await t.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).toMatchObject({
        status: 'CANCELLED',
        cancelledById: null,
        blamedId: null,
      });
      expect(await t.prisma.device.count({ where: { userId: pro } })).toBe(0);
      expect(await typesFor(client)).toContain('booking.cancelled');
      const agent = await t.as(client);
      // One already finished is closed by the client as usual.
      expect((await agent.post(`/bookings/${done.id}/reviews`).send({ stars: 4 })).status).toBe(201);
      expect((await agent.get(`/bookings/${booking.id}`)).body).toMatchObject({ status: 'CANCELLED', cancelledById: null });
      expect((await agent.post(`/orders/${order.id}/reopen`)).status).toBe(201);
      expect((await agent.get(`/professionals/${pro}`)).status).toBe(404);
      expect((await agent.get(`/users/${pro}/profile`)).status).toBe(404);
      expect((await agent.post('/conversations').send({ professionalId: pro })).status).toBe(404);
      const [chat] = (await agent.get('/conversations')).body;
      expect(chat).toMatchObject({ blocked: true, blockedByMe: false });
      expect((await agent.post(`/conversations/${chat.id}/messages`).send({ text: 'Oi' })).status).toBe(403);

      // Undone: back in the search, but the service does not come back.
      await lift(id);
      expect((await search(client, category)).map((p) => p.id)).toEqual([pro]);
      expect((await agent.get(`/bookings/${booking.id}`)).body.status).toBe('CANCELLED');
    });

    it('client: the professional is told and gets the slot back', async () => {
      const { category, pro, client, address } = await pair();
      const { booking } = await flow.booking(client, pro, category, address);
      await t.prisma.professionalProfile.update({ where: { userId: pro }, data: { status: 'BUSY' } });
      await ban(client);
      expect(await t.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).toMatchObject({ status: 'CANCELLED' });
      expect(await t.prisma.professionalProfile.findUniqueOrThrow({ where: { userId: pro } })).toMatchObject({ status: 'AVAILABLE' });
      expect(await typesFor(pro)).toContain('booking.cancelled');
    });

    it('stops the subscription first: when Asaas fails, nobody is banned', async () => {
      const { pro } = await pair();
      const asaas = t.app.get<AsaasService, FakeAsaasService>(AsaasService);
      await t.prisma.subscription.update({
        where: { professionalId: pro },
        data: {
          status: 'ACTIVE',
          billingMethod: 'CARD',
          asaasSubscriptionId: `sub_${pro}`,
          nextChargeAt: new Date(Date.now() + 5 * 86_400_000),
        },
      });
      const cancel = jest.spyOn(asaas, 'cancelSubscription').mockRejectedValueOnce(new Error('down'));
      expect((await punish(pro, { kind: 'BAN', reason: 'Ameaçou um cliente.' })).status).toBe(503);
      expect((await me(pro)).status).toBe(200);
      await ban(pro);
      expect(cancel).toHaveBeenLastCalledWith(`sub_${pro}`);
      expect(await t.prisma.subscription.findUniqueOrThrow({ where: { professionalId: pro } })).toMatchObject({
        status: 'CANCELLED',
        asaasSubscriptionId: null,
      });
      cancel.mockRestore();
    });

    it('keeps the e-mail and the CPF, so neither opens another account', async () => {
      const { category, pro } = await pair();
      const cpf = cpfFrom(481_516_234);
      const email = `${pro}@teste.lebre.invalid`;
      await t.app.get(ProfessionalsService).saveCpf(pro, cpf);
      await t.prisma.user.update({ where: { id: pro }, data: { email } });
      await ban(pro);
      // The sign-in e-mail still belongs to the banned account, and the CPF is refused on another one.
      expect(await t.prisma.user.findUniqueOrThrow({ where: { id: pro } })).toMatchObject({ email, deletedAt: null });
      const again = await fx.professional(category);
      expect((await (await t.as(again)).post('/professionals/me/cpf/check').send({ cpf })).body.code).toBe('cpf_in_use');
    });
  });

  describe('admin site', () => {
    it('from a report: closes it, links to it and keeps everything in the history', async () => {
      const [author, person, other] = [await fx.user(), await fx.user(), await fx.user()];
      const { body } = await (
        await t.as(author)
      )
        .post(`/users/${person}/reports`)
        .send({ reason: 'SCAM', details: 'Pediu dinheiro antes.' });
      const reportId = body.report.id as string;
      expect((await punish(other, { kind: 'WARNING', reason: 'Não é sobre ela.', reportId })).status).toBe(400);

      const res = await punish(person, { kind: 'SUSPENSION', days: 7, reason: 'Pediu pagamento adiantado.', reportId });
      expect(res.body).toMatchObject({ reportedByPeople: 1, sanctions: [{ kind: 'SUSPENSION', reportId, liftedAt: null }] });
      expect(await t.prisma.report.findUniqueOrThrow({ where: { id: reportId } })).toMatchObject({ status: 'REVIEWED', reviewerId: admin });
      const closed = (await (await adminAgent()).get('/admin/reports?status=CLOSED')).body as { id: string; target: object }[];
      expect(closed.find((r) => r.id === reportId)!.target).toMatchObject({ suspendedUntil: expect.any(String), bannedAt: null });

      expect((await lift(res.body.sanctions[0].id)).body.sanctions).toEqual([expect.objectContaining({ liftedAt: expect.any(String) })]);
      const actions = (await (await adminAgent()).get('/admin/actions')).body as {
        action: string;
        subjectId: string;
        note: string | null;
      }[];
      const mine = actions.filter((a) => a.subjectId === person);
      expect(mine.map((a) => a.action).sort()).toEqual(['account.sanction_lifted', 'account.suspended', 'report.reviewed']);
      expect(mine.find((a) => a.action === 'account.suspended')!.note).toMatch(/^7 dias, até \d\d\/\d\d\. Pediu pagamento adiantado\.$/);
    });

    it('lists who is suspended or banned now, and shows what a ban would cancel', async () => {
      const { category, pro, client, address } = await pair();
      await flow.booking(client, pro, category, address);
      expect((await (await adminAgent()).get(`/admin/users/${pro}`)).body).toMatchObject({
        professional: { verified: true, paying: false },
        openWork: { bookedServices: 1, openOrders: 0, activeQuotes: 0 },
        sanctions: [],
      });
      await suspend(pro);
      await ban(client);
      const list = async () =>
        (await (await adminAgent()).get('/admin/users?standing=sanctioned&pageSize=100')).body.items as { id: string }[];
      const ids = (await list()).map((u) => u.id);
      expect(ids).toEqual(expect.arrayContaining([pro, client]));
      expect(ids).not.toContain(admin);
      expect((await list()).find((u) => u.id === client)).toMatchObject({ bannedAt: expect.any(String), suspendedUntil: null });
    });
  });
});
