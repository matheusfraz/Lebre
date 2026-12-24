import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow } from '../support/fixtures';
import { TEST_SUPABASE_URL } from '../support/test-env';

/** The other side's photo shows wherever their name does, not only on their profile. */
describe('Profile photos on lists and details', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });

  afterAll(() => t.close());

  const withPhoto = async (id: string) => {
    const photoPath = `profiles/${id}/photo.jpg`;
    await t.prisma.user.update({ where: { id }, data: { photoPath } });
    return `${TEST_SUPABASE_URL}/public/${photoPath}`;
  };

  it('chats, quotes and services carry the photo address of both sides, never the stored path', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const pro = await fx.professional(category);
    const clientPhoto = await withPhoto(client);
    const proPhoto = await withPhoto(pro);
    const { order, booking } = await flow.booking(client, pro, category, await fx.address(client));
    const asClient = await t.as(client);
    const asPro = await t.as(pro);

    for (const side of [asClient, asPro]) {
      const chats = await side.get('/conversations');
      expect(chats.body).toHaveLength(1);
      expect(chats.body[0].client.photoUrl).toBe(clientPhoto);
      expect(chats.body[0].professional.user.photoUrl).toBe(proPhoto);
      expect(JSON.stringify(chats.body[0].client)).not.toContain('photoPath');

      const service = await side.get(`/bookings/${booking.id}`);
      expect(service.body.client.photoUrl).toBe(clientPhoto);
      expect(service.body.professional).toMatchObject({ userId: pro, user: { photoUrl: proPhoto } });
    }

    const received = await asClient.get(`/orders/${order.id}/quotes`);
    expect(received.body[0].professional).toMatchObject({ userId: pro, user: { photoUrl: proPhoto } });
    const sent = await asPro.get('/quotes/mine');
    expect(sent.body[0].order.client.photoUrl).toBe(clientPhoto);
    expect(sent.body[0].order.client).not.toHaveProperty('phone');
  });

  it('a direct order carries the photo of the professional it was sent to, null while they have none', async () => {
    const category = await fx.category();
    const client = await fx.user('Cliente');
    const pro = await fx.professional(category);
    const addressId = await fx.address(client);
    const asClient = await t.as(client);
    const res = await asClient.post('/orders').send({
      type: 'DIRECT',
      targetProfessionalId: pro,
      categoryId: category,
      addressId,
      description: 'Trocar o chuveiro do banheiro, parou de esquentar.',
      urgency: 'WITHIN_7D',
    });
    expect(res.status).toBe(201);
    const list = async () => (await asClient.get('/orders')).body[0].targetProfessional;
    const detail = async () => (await asClient.get(`/orders/${res.body.id}`)).body.targetProfessional;

    expect(await list()).toMatchObject({ userId: pro, user: { photoUrl: null } });
    const photo = await withPhoto(pro);
    expect(await list()).toMatchObject({ userId: pro, user: { photoUrl: photo } });
    expect(await detail()).toMatchObject({ userId: pro, user: { photoUrl: photo } });
  });
});
