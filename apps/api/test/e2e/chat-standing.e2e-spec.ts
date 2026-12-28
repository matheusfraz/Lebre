import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';

/** What the list of chats says under the last message, and the services shown inside a chat. */
describe('Where a chat stands', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });

  afterAll(() => t.close());

  async function people() {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const address = await fx.address(client);
    const pro = await fx.professional(category, 'Ana');
    return { category, client, address, pro };
  }

  /** As each of the two reads it: always the same. */
  async function standing(client: string, pro: string) {
    const seen = await Promise.all(
      [client, pro].map(async (user) => {
        const res = await (await t.as(user)).get('/conversations');
        expect(res.status).toBe(200);
        const chats = res.body as { clientId: string; professionalId: string; standing: { kind: string } | null }[];
        return chats.find((c) => c.clientId === client && c.professionalId === pro)!.standing;
      }),
    );
    expect(seen[0]).toEqual(seen[1]);
    return seen[0];
  }

  it('is empty before any order', async () => {
    const { client, pro } = await people();
    expect((await (await t.as(client)).post('/conversations').send({ professionalId: pro })).status).toBe(201);
    expect(await standing(client, pro)).toBeNull();
  });

  it('follows a direct order, its quote, the service and its end', async () => {
    const { category, client, address, pro } = await people();
    const order = await (await t.as(client)).post('/orders').send({
      type: 'DIRECT',
      targetProfessionalId: pro,
      categoryId: category,
      addressId: address,
      description: 'Pintar a parede da sala de branco gelo.',
    });
    expect(order.status).toBe(201);
    expect(await standing(client, pro)).toEqual({ kind: 'ORDER' });

    const quote = await flow.quote(pro, order.body.id, 7_500);
    expect(await standing(client, pro)).toEqual({ kind: 'QUOTE', amountCents: 7_500 });

    const booking = await flow.accept(client, quote.id);
    const { scheduledStart } = await t.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(await standing(client, pro)).toEqual({
      kind: 'SERVICE',
      scheduledStart: scheduledStart.toISOString(),
      startedAt: null,
      completedByProAt: null,
    });

    await flow.complete(client, pro, booking.id);
    expect(await standing(client, pro)).toEqual({ kind: 'DONE' });
  });

  it('goes back to empty when the only quote is rejected', async () => {
    const { category, client, address, pro } = await people();
    const order = await flow.openOrder(client, category, address);
    const quote = await flow.quote(pro, order.id);
    expect((await (await t.as(client)).post(`/quotes/${quote.id}/reject`)).status).toBe(201);
    expect(await standing(client, pro)).toBeNull();
  });

  it('shows the soonest of two services', async () => {
    const { category, client, address, pro } = await people();
    await flow.booking(client, pro, category, address);
    const { booking } = await flow.booking(client, pro, category, address);
    const soon = new Date(Date.now() + 86_400_000);
    await t.prisma.booking.update({ where: { id: booking.id }, data: { scheduledStart: soon } });
    expect(await standing(client, pro)).toMatchObject({ kind: 'SERVICE', scheduledStart: soon.toISOString() });
  });

  it('lists only the services between the two, from both sides', async () => {
    const { category, client, address, pro } = await people();
    const other = await fx.user('Outro');
    const otherAddress = await fx.address(other);
    const mine = await flow.booking(client, pro, category, address);
    await flow.complete(client, pro, mine.booking.id);
    const theirs = await flow.booking(other, pro, category, otherAddress);

    const ids = async (user: string, query: string) =>
      ((await (await t.as(user)).get(`/bookings?${query}`)).body as { id: string }[]).map((b) => b.id);
    expect(await ids(pro, `as=professional&withUserId=${client}`)).toEqual([mine.booking.id]);
    expect(await ids(client, `as=client&withUserId=${pro}`)).toEqual([mine.booking.id]);
    // Someone else's id never opens their services.
    expect(await ids(client, `as=professional&withUserId=${other}`)).toEqual([]);
    expect(await ids(pro, 'as=professional')).toEqual(expect.arrayContaining([mine.booking.id, theirs.booking.id]));
    expect((await (await t.as(client)).get('/bookings?withUserId=x')).status).toBe(400);
  });
});
