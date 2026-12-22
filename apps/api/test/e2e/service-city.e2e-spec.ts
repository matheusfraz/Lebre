import { createTestApp, type TestApp } from '../support/app';
import { CITIES, Fixtures, Flow, JUIZ_DE_FORA, LEOPOLDINA } from '../support/fixtures';
import { expectDenied } from '../support/scenario';

/**
 * A professional serves one city, any city of Brazil: clients see the professionals of the city of the
 * address they are looking at, and open orders reach the professionals of the order's city. Cities are
 * matched by id, so two cities with the same name in different states never mix.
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

  describe('searching for a city', () => {
    const find = async (q: string) => {
      const res = await (await t.as(await fx.user())).get('/cities').query({ q });
      expect(res.status).toBe(200);
      return res.body as { id: number; name: string; state: string }[];
    };

    it('finds any city of Brazil by the start of its name, accents and case aside', async () => {
      expect((await find('leopol'))[0]).toEqual({ id: CITIES.Leopoldina.id, name: 'Leopoldina', state: 'MG' });
      expect((await find('SAO JOAO DEL'))[0]).toMatchObject({ name: 'São João del Rei', state: 'MG' });
    });

    it('names that start with the text come before those that only contain it', async () => {
      const names = (await find('leopoldina')).map((c) => c.name);
      expect(names[0]).toBe('Leopoldina');
      expect(names).toEqual(expect.arrayContaining(['Colônia Leopoldina', 'Santa Leopoldina']));
    });

    it('a trailing state narrows the cities with the same name', async () => {
      expect((await find('bom jesus')).filter((c) => c.name === 'Bom Jesus').length).toBeGreaterThan(1);
      expect(await find('Bom Jesus, RS')).toEqual([{ id: CITIES['Bom Jesus RS'].id, name: 'Bom Jesus', state: 'RS' }]);
    });
  });

  describe('becoming a professional', () => {
    const become = async (userId: string, body: Record<string, unknown>) =>
      (await t.as(userId)).post('/professionals').send({ categoryIds: [await fx.category()], ...body });

    it('picks any city of Brazil by its id, saved with its name and state', async () => {
      const user = await fx.user();
      const res = await become(user, { cityId: CITIES.Cataguases.id });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ cityId: CITIES.Cataguases.id, city: 'Cataguases', state: 'MG' });
    });

    it('an id that is not a city is refused, and so is a city typed as text', async () => {
      const user = await fx.user();
      expect((await become(user, { cityId: 9999999 })).status).toBe(400);
      expect((await become(user, { city: 'Leopoldina' })).status).toBe(400);
      expect(await t.prisma.professionalProfile.count({ where: { userId: user } })).toBe(0);
    });

    it('a base point or a radius is not accepted', async () => {
      const user = await fx.user();
      const res = await become(user, { cityId: CITIES.Leopoldina.id, baseLatitude: LEOPOLDINA.latitude, radiusKm: 15 });
      expect(res.status).toBe(400);
    });

    it('the professional can move to another city, and the profile shows the new one', async () => {
      const pro = await fx.professional(await fx.category());
      expect((await (await t.as(pro)).patch('/professionals/me').send({ cityId: 123 })).status).toBe(400);
      const res = await (await t.as(pro)).patch('/professionals/me').send({ cityId: CITIES['Bom Jesus SC'].id });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ city: 'Bom Jesus', state: 'SC' });
      const pub = await (await t.as(await fx.user())).get(`/professionals/${pro}`);
      expect(pub.body).toMatchObject({ city: 'Bom Jesus', state: 'SC' });
    });

    it('the city served does not change the default address, nor the other way round', async () => {
      const pro = await fx.professional(await fx.category());
      const home = await fx.address(pro, 'Rua de Casa, 1', 'Cataguases');
      await (await t.as(pro)).patch('/professionals/me').send({ cityId: CITIES['Juiz de Fora'].id });
      expect((await t.prisma.address.findUniqueOrThrow({ where: { id: home } })).city).toBe('Cataguases');
      expect((await t.prisma.professionalProfile.findUniqueOrThrow({ where: { userId: pro } })).city).toBe('Juiz de Fora');
    });
  });

  describe('client search', () => {
    let category: string;
    let leopoldinaPro: string;
    let juizDeForaPro: string;
    let rsPro: string;

    beforeAll(async () => {
      category = await fx.category();
      leopoldinaPro = await fx.professional(category, 'Leo');
      juizDeForaPro = await fx.professional(category, 'JF', 'Juiz de Fora');
      rsPro = await fx.professional(category, 'RS', 'Bom Jesus RS');
    });

    const search = async (cityId: number) => {
      const res = await (await t.as(await fx.user())).get('/professionals').query({ categoryId: category, cityId });
      expect(res.status).toBe(200);
      return (res.body as { id: string }[]).map((p) => p.id);
    };

    it('shows only the professionals of the city the client is looking at', async () => {
      expect(await search(CITIES.Leopoldina.id)).toEqual([leopoldinaPro]);
      expect(await search(CITIES['Juiz de Fora'].id)).toEqual([juizDeForaPro]);
    });

    it('a city with the same name in another state shows nobody from the first', async () => {
      expect(await search(CITIES['Bom Jesus RS'].id)).toEqual([rsPro]);
      expect(await search(CITIES['Bom Jesus SC'].id)).toEqual([]);
    });

    it('a city without professionals shows nobody', async () => {
      expect(await search(CITIES.Cataguases.id)).toEqual([]);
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
    });

    it('never reach a professional of a city with the same name in another state', async () => {
      const category = await fx.category();
      const rsPro = await fx.professional(category, 'RS', 'Bom Jesus RS');
      const scPro = await fx.professional(category, 'SC', 'Bom Jesus SC');
      const client = await fx.user();
      const order = await flow.openOrder(client, category, await fx.address(client, 'Rua Central, 5', 'Bom Jesus SC'));
      const seen = await t.prisma.orderVisibility.findMany({ where: { orderId: order.id } });
      expect(seen.map((v) => v.professionalId)).toEqual([scPro]);
      expect(seen.map((v) => v.professionalId)).not.toContain(rsPro);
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

    it("without a point, the address is saved at its city's center", async () => {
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

    it('works the same for any city of Brazil', async () => {
      const res = await save(await fx.user(), { zipCode: '36770000', number: '10' });
      expect(res.status).toBe(201);
      expect(await pointOf(res.body.id)).toEqual({ latitude: CITIES.Cataguases.latitude, longitude: CITIES.Cataguases.longitude });
    });
  });
});
