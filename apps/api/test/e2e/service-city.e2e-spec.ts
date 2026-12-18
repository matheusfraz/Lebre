import { createTestApp, type TestApp } from '../support/app';
import { Fixtures, Flow, JUIZ_DE_FORA, LEOPOLDINA } from '../support/fixtures';
import { expectDenied } from '../support/scenario';

/**
 * A professional serves one city (Leopoldina or Juiz de Fora): clients see the professionals of the city
 * of the address they are looking at, and open orders reach the professionals of the order's city.
 * The default address (its city is the one on the profile) changes only on purpose.
 */
describe('Service city and default address', () => {
  let t: TestApp;
  let fx: Fixtures;
  let flow: Flow;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    flow = new Flow(t);
  });

  afterAll(() => t.close());

  describe('becoming a professional', () => {
    const become = async (userId: string, city: string) =>
      (await t.as(userId)).post('/professionals').send({ city, categoryIds: [await fx.category()] });

    it('picks one of the cities Lebre serves, saved with its own spelling', async () => {
      const user = await fx.user();
      const res = await become(user, '  juiz de  fora ');
      expect(res.status).toBe(201);
      expect(res.body.city).toBe('Juiz de Fora');
      expect(res.body).not.toHaveProperty('radiusKm');
      expect(res.body).not.toHaveProperty('baseLatitude');
    });

    it('a city Lebre does not serve is refused', async () => {
      const user = await fx.user();
      expect((await become(user, 'Cataguases')).status).toBe(400);
      expect(await t.prisma.professionalProfile.count({ where: { userId: user } })).toBe(0);
    });

    it('a base point or a radius is no longer accepted', async () => {
      const user = await fx.user();
      const res = await (await t.as(user)).post('/professionals').send({
        city: 'Leopoldina',
        categoryIds: [await fx.category()],
        baseLatitude: LEOPOLDINA.latitude,
        baseLongitude: LEOPOLDINA.longitude,
        radiusKm: 15,
      });
      expect(res.status).toBe(400);
    });

    it('the professional can move to the other served city, never to one outside', async () => {
      const pro = await fx.professional(await fx.category());
      expect((await (await t.as(pro)).patch('/professionals/me').send({ city: 'São Paulo' })).status).toBe(400);
      const res = await (await t.as(pro)).patch('/professionals/me').send({ city: 'JUIZ DE FORA' });
      expect(res.status).toBe(200);
      expect(res.body.city).toBe('Juiz de Fora');
    });
  });

  describe('client search', () => {
    let category: string;
    let leopoldinaPro: string;
    let juizDeForaPro: string;

    beforeAll(async () => {
      category = await fx.category();
      leopoldinaPro = await fx.professional(category, 'Leo');
      juizDeForaPro = await fx.professional(category, 'JF', 'Juiz de Fora');
    });

    const search = async (city: string) => {
      const res = await (await t.as(await fx.user())).get('/professionals').query({ categoryId: category, city });
      expect(res.status).toBe(200);
      return res.body as { id: string; distanceKm?: number }[];
    };

    it('shows only the professionals of the city the client is looking at', async () => {
      expect((await search('Leopoldina')).map((p) => p.id)).toEqual([leopoldinaPro]);
      expect((await search('juiz de fora')).map((p) => p.id)).toEqual([juizDeForaPro]);
    });

    it('a city Lebre does not serve shows nobody', async () => {
      expect(await search('Cataguases')).toEqual([]);
    });

    it('no distance is shown: everyone serves the whole city', async () => {
      expect((await search('Leopoldina'))[0]).not.toHaveProperty('distanceKm');
    });
  });

  describe('open orders', () => {
    it("reach only the professionals of the order address's city", async () => {
      const category = await fx.category();
      const leopoldinaPro = await fx.professional(category, 'Leo');
      const juizDeForaPro = await fx.professional(category, 'JF', 'Juiz de Fora');
      const client = await fx.user();
      // The client lives in Leopoldina but asks for a service in Juiz de Fora.
      await fx.address(client, 'Rua de Casa, 1');
      const jfAddress = await fx.address(client, 'Rua Halfeld, 50', 'Juiz de Fora');
      const order = await flow.openOrder(client, category, jfAddress);

      const seen = await t.prisma.orderVisibility.findMany({ where: { orderId: order.id } });
      expect(seen.map((v) => v.professionalId)).toEqual([juizDeForaPro]);

      const available = async (pro: string) =>
        ((await (await t.as(pro)).get('/orders/available')).body as { id: string }[]).map((o) => o.id);
      expect(await available(juizDeForaPro)).toContain(order.id);
      expect(await available(leopoldinaPro)).not.toContain(order.id);
      const card = ((await (await t.as(juizDeForaPro)).get('/orders/available')).body as { id: string }[]).find((o) => o.id === order.id);
      expect(card).not.toHaveProperty('distanceKm');
    });
  });

  describe('default address', () => {
    const create = async (userId: string, zipCode: string, number: string) => {
      const point = zipCode.startsWith('360') ? JUIZ_DE_FORA : LEOPOLDINA;
      const res = await (await t.as(userId)).post('/users/me/addresses').send({ zipCode, number, ...point });
      expect(res.status).toBe(201);
      return res.body as { id: string; isDefault: boolean; city: string };
    };
    const list = async (userId: string) =>
      ((await (await t.as(userId)).get('/users/me/addresses')).body as { id: string; isDefault: boolean }[]).map((a) => [
        a.id,
        a.isDefault,
      ]);

    it('the first address is the default one, the next ones are not', async () => {
      const user = await fx.user();
      const home = await create(user, '36700100', '1');
      const work = await create(user, '36010000', '2');
      expect(home.isDefault).toBe(true);
      expect(work.isDefault).toBe(false);
      expect(await list(user)).toEqual([
        [home.id, true],
        [work.id, false],
      ]);
    });

    it('picking another default moves it, listed first', async () => {
      const user = await fx.user();
      const home = await create(user, '36700100', '1');
      const work = await create(user, '36010000', '2');
      const res = await (await t.as(user)).patch(`/users/me/addresses/${work.id}/default`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: work.id, isDefault: true, city: 'Juiz de Fora' });
      expect(await list(user)).toEqual([
        [work.id, true],
        [home.id, false],
      ]);
    });

    it('deleting the default passes it to the oldest remaining address', async () => {
      const user = await fx.user();
      const home = await create(user, '36700100', '1');
      const work = await create(user, '36010000', '2');
      const third = await create(user, '36700100', '3');
      expect((await (await t.as(user)).delete(`/users/me/addresses/${home.id}`)).status).toBe(204);
      expect(await list(user)).toEqual([
        [work.id, true],
        [third.id, false],
      ]);
    });

    it("another user cannot make someone else's address their default", async () => {
      const owner = await fx.user();
      const stranger = await fx.user();
      await create(owner, '36700100', '1');
      const second = await create(owner, '36010000', '2');
      expectDenied(await (await t.as(stranger)).patch(`/users/me/addresses/${second.id}/default`));
      expect((await t.prisma.address.findUniqueOrThrow({ where: { id: second.id } })).isDefault).toBe(false);
    });

    it('the database keeps at most one default per user', async () => {
      const user = await fx.user();
      const home = await create(user, '36700100', '1');
      const work = await create(user, '36010000', '2');
      await expect(t.prisma.address.update({ where: { id: work.id }, data: { isDefault: true } })).rejects.toThrow();
      expect((await t.prisma.address.findUniqueOrThrow({ where: { id: home.id } })).isDefault).toBe(true);
    });
  });

  describe('saving an address when the phone cannot find it on the map', () => {
    const save = async (userId: string, body: Record<string, unknown>) => (await t.as(userId)).post('/users/me/addresses').send(body);
    const pointOf = async (id: string) => {
      const a = await t.prisma.address.findUniqueOrThrow({ where: { id } });
      return { latitude: a.latitude, longitude: a.longitude };
    };

    it('without a point, a CEP of a served city is saved at the city center', async () => {
      const res = await save(await fx.user(), { zipCode: '36700100', number: '196' });
      expect(res.status).toBe(201);
      expect(res.body.city).toBe('Leopoldina');
      expect(await pointOf(res.body.id)).toEqual(LEOPOLDINA);
    });

    it("a point the phone found inside the CEP's city is kept", async () => {
      const near = { latitude: -21.53, longitude: -42.65 };
      const res = await save(await fx.user(), { zipCode: '36700100', number: '196', ...near });
      expect(res.status).toBe(201);
      expect(await pointOf(res.body.id)).toEqual(near);
    });

    it("a point far from the CEP's city (the same street name elsewhere) gives way to the city center", async () => {
      const saoPaulo = { latitude: -23.55, longitude: -46.63 };
      const res = await save(await fx.user(), { zipCode: '36700100', number: '196', ...saoPaulo });
      expect(res.status).toBe(201);
      expect(await pointOf(res.body.id)).toEqual(LEOPOLDINA);
    });

    it('a CEP of a city Lebre does not serve is still refused', async () => {
      const user = await fx.user();
      const res = await save(user, { zipCode: '36770000', number: '10' });
      expect(res.status).toBe(400);
      expect(res.body.message).toMatch(/area/i);
      expect(await t.prisma.address.count({ where: { userId: user } })).toBe(0);
    });
  });
});
