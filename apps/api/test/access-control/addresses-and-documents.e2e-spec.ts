import { BusinessRules } from '../../src/config/business-rules';
import { ADMIN_CLAIMS, createTestApp, type TestApp } from '../support/app';
import { CITIES, LEOPOLDINA } from '../support/fixtures';
import { buildCast, expectDenied } from '../support/scenario';

/** A valid CPF (check digits) used only in tests. */
const TEST_CPF = '529.982.247-25';
const BIRTH_DATE = '1990-05-21';

describe('Access control: addresses, profile photo and verification documents', () => {
  let t: TestApp;
  let c: Awaited<ReturnType<typeof buildCast>>;

  beforeAll(async () => {
    t = await createTestApp();
    c = await buildCast(t);
  });

  afterAll(() => t.close());

  describe('addresses', () => {
    const address = () => t.prisma.address.findUnique({ where: { id: c.ownerAddress } });

    it("another user's address list does not include it", async () => {
      const res = await (await t.as(c.stranger)).get('/users/me/addresses');
      expect(res.status).toBe(200);
      expect(res.body.map((a: { id: string }) => a.id)).toEqual([c.strangerAddress]);
    });

    it('another user cannot change the address', async () => {
      expectDenied(await (await t.as(c.stranger)).patch(`/users/me/addresses/${c.ownerAddress}`).send({ complement: 'Fundos' }));
      expect((await address())?.complement).toBeNull();
    });

    it('another user cannot delete the address', async () => {
      expectDenied(await (await t.as(c.stranger)).delete(`/users/me/addresses/${c.ownerAddress}`));
      expect(await address()).not.toBeNull();
    });

    it('a new address always belongs to whoever creates it', async () => {
      const res = await (
        await t.as(c.stranger)
      )
        .post('/users/me/addresses')
        .send({ label: 'Casa', zipCode: '36700-100', number: '5', latitude: -21.53, longitude: -42.64, userId: c.owner });
      // userId is not a field of the body: validation refuses it.
      expect(res.status).toBe(400);
    });

    it('the classification ("Casa", "Trabalho") is optional: the address is named by its street', async () => {
      const res = await (
        await t.as(c.stranger)
      )
        .post('/users/me/addresses')
        .send({ zipCode: '36700100', number: '9', latitude: -21.53, longitude: -42.64 });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ text: 'Rua do Teste, 9', label: null, userId: c.stranger });
    });
  });

  describe('new address from the CEP', () => {
    const post = async (body: object) =>
      (await t.as(c.stranger)).post('/users/me/addresses').send({ latitude: -21.53, longitude: -42.64, ...body });

    it('the CEP lookup gives street, neighborhood and city', async () => {
      const res = await (await t.as(c.stranger)).get('/users/me/addresses/cep/36700-100');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ zipCode: '36700-100', street: 'Rua do Teste', neighborhood: 'Centro', city: 'Leopoldina', state: 'MG' });
      expect((await (await t.as(c.stranger)).get('/users/me/addresses/cep/99999999')).status).toBe(404);
      expect((await (await t.as(c.stranger)).get('/users/me/addresses/cep/123')).status).toBe(400);
    });

    it('the CEP of a street, for a location that gave only the city CEP', async () => {
      const find = async (query: string) => (await t.as(c.stranger)).get(`/users/me/addresses/cep?${query}`);
      const res = await find('state=mg&city=Leopoldina&street=Rua%20do%20Teste&number=12');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ zipCode: '36700-100', street: 'Rua do Teste', neighborhood: 'Centro', city: 'Leopoldina', state: 'MG' });
      expect((await find('state=MG&city=Leopoldina&street=Rua%20Sem%20CEP')).status).toBe(404);
      expect((await find('state=Minas&city=Leopoldina&street=Rua%20do%20Teste')).status).toBe(400);
    });

    it('street, neighborhood, city and state come from the CEP, not from the body', async () => {
      const res = await post({
        zipCode: '36700100',
        number: '42',
        complement: 'Apto 3',
        street: 'Rua Inventada',
        neighborhood: 'Outro',
        city: 'São Paulo',
      });
      // A city is not a field of the body: validation refuses it.
      expect(res.status).toBe(400);

      const ok = await post({ zipCode: '36700100', number: '42', complement: 'Apto 3', street: 'Rua Inventada', neighborhood: 'Outro' });
      expect(ok.status).toBe(201);
      expect(ok.body).toMatchObject({
        text: 'Rua do Teste, 42',
        complement: 'Apto 3',
        neighborhood: 'Centro',
        city: 'Leopoldina',
        state: 'MG',
        zipCode: '36700-100',
      });
    });

    it('a CEP for the whole city needs the street and the neighborhood, and keeps its city', async () => {
      expect((await post({ zipCode: '36700000', number: '10' })).status).toBe(400);
      const res = await post({ zipCode: '36700000', number: '10', street: 'Rua das Palmeiras', neighborhood: 'Bela Vista' });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ text: 'Rua das Palmeiras, 10', neighborhood: 'Bela Vista', city: 'Leopoldina' });
    });

    it('an unknown CEP, or a CEP whose city is not in the list of cities, is refused', async () => {
      expect((await post({ zipCode: '99999999', number: '1' })).status).toBe(400);
      const unknown = await (await t.as(c.stranger)).post('/users/me/addresses').send({ zipCode: '11111000', number: '1' });
      expect(unknown.status).toBe(400);
      expect(unknown.body.message).toMatch(/city/i);
    });

    it('a CEP from any city of Brazil is accepted and linked to its city', async () => {
      const res = await (await t.as(c.stranger)).post('/users/me/addresses').send({ zipCode: '36770000', number: '1' });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ city: 'Cataguases', state: 'MG', cityId: CITIES.Cataguases.id });
      const saved = await t.prisma.address.findUniqueOrThrow({ where: { id: res.body.id } });
      expect({ latitude: saved.latitude, longitude: saved.longitude }).toEqual({
        latitude: CITIES.Cataguases.latitude,
        longitude: CITIES.Cataguases.longitude,
      });
    });

    it('cities with the same name are told apart by the state', async () => {
      const rs = await (await t.as(c.stranger)).post('/users/me/addresses').send({ zipCode: '95290000', number: '1' });
      const sc = await (await t.as(c.stranger)).post('/users/me/addresses').send({ zipCode: '89824000', number: '1' });
      expect(rs.body).toMatchObject({ city: 'Bom Jesus', state: 'RS', cityId: CITIES['Bom Jesus RS'].id });
      expect(sc.body).toMatchObject({ city: 'Bom Jesus', state: 'SC', cityId: CITIES['Bom Jesus SC'].id });
    });

    it("a point outside the CEP's city gives way to the city center", async () => {
      const res = await post({ zipCode: '36700100', number: '1', latitude: -23.56, longitude: -46.65 });
      expect(res.status).toBe(201);
      const saved = await t.prisma.address.findUniqueOrThrow({ where: { id: res.body.id } });
      expect({ latitude: saved.latitude, longitude: saved.longitude }).toEqual(LEOPOLDINA);
    });

    it('only the classification and the complement can change later', async () => {
      const owner = await t.as(c.owner);
      expect((await owner.patch(`/users/me/addresses/${c.ownerAddress}`).send({ complement: 'Casa 2' })).status).toBe(200);
      expect((await owner.patch(`/users/me/addresses/${c.ownerAddress}`).send({ city: 'São Paulo' })).status).toBe(400);
      expect((await t.prisma.address.findUniqueOrThrow({ where: { id: c.ownerAddress } })).city).toBe('Leopoldina');
    });

    it('the owner can change and delete their own address', async () => {
      const owner = await t.as(c.owner);
      expect((await owner.patch(`/users/me/addresses/${c.ownerAddress}`).send({ label: 'Trabalho' })).status).toBe(200);
      const extra = await t.prisma.address.create({
        data: {
          userId: c.owner,
          label: 'Outro',
          text: 'Rua Extra, 3',
          neighborhood: 'Centro',
          city: 'Leopoldina',
          cityId: CITIES.Leopoldina.id,
          latitude: -21.53,
          longitude: -42.64,
        },
      });
      expect((await owner.delete(`/users/me/addresses/${extra.id}`)).status).toBe(204);
    });
  });

  describe('address used by an order', () => {
    it('cannot be deleted, so the order keeps its address', async () => {
      const address = await t.prisma.address.create({
        data: {
          userId: c.stranger,
          label: 'Pedido',
          text: 'Rua do Pedido, 7',
          neighborhood: 'Centro',
          city: 'Leopoldina',
          cityId: CITIES.Leopoldina.id,
          latitude: -21.53,
          longitude: -42.64,
        },
      });
      await c.flow.openOrder(c.stranger, c.category, address.id);
      expect((await (await t.as(c.stranger)).delete(`/users/me/addresses/${address.id}`)).status).toBe(409);
      expect(await t.prisma.address.count({ where: { id: address.id } })).toBe(1);
    });
  });

  describe('reviews I received', () => {
    beforeAll(async () => {
      const { booking } = await c.flow.booking(c.owner, c.pro, c.category, c.ownerAddress);
      await t.prisma.review.createMany({
        data: [
          {
            bookingId: booking.id,
            authorId: c.owner,
            targetId: c.pro,
            stars: 4,
            comment: 'Bom serviço',
            about: 'PROFESSIONAL',
            revealAt: new Date(),
          },
          { bookingId: booking.id, authorId: c.pro, targetId: c.owner, stars: 5, comment: null, about: 'CLIENT', revealAt: new Date() },
        ],
      });
    });

    it('each user sees only the reviews about them, with only the public data of the author', async () => {
      const res = await (await t.as(c.pro)).get('/users/me/reviews');
      expect(res.status).toBe(200);
      expect(res.body.count).toBe(1);
      expect(res.body.average).toBe(4);
      // Exactly the fields that open the author's profile: no e-mail, phone or anything else of the account.
      const author = { id: c.owner, name: expect.stringMatching(/^Dono /), photoUrl: null, isProfessional: false, deletedAt: null };
      expect(res.body.reviews).toEqual([
        // The scenario's service was not completed, so it is not one of their services together.
        { stars: 4, comment: 'Bom serviço', about: 'PROFESSIONAL', createdAt: expect.any(String), services: 0, author },
      ]);

      const owner = await (await t.as(c.owner)).get('/users/me/reviews');
      expect(owner.body.reviews.map((r: { stars: number; about: string }) => [r.stars, r.about])).toEqual([[5, 'CLIENT']]);
      // One rating is not enough for a client average: professionals see "Novo no Lebre".
      expect(owner.body.asClient).toEqual({ average: null, count: 1 });
    });

    it('someone with no reviews gets an empty list', async () => {
      const res = await (await t.as(c.rivalPro)).get('/users/me/reviews');
      expect(res.body).toEqual({
        average: null,
        count: 0,
        reviews: [],
        asClient: { average: null, count: 0 },
        clientKeptPercent: null,
        waiting: 0,
      });
    });
  });

  describe('profile photo', () => {
    const photoPath = async (userId: string) => (await t.prisma.user.findUniqueOrThrow({ where: { id: userId } })).photoPath;

    it("a user cannot use a photo uploaded by someone else's link", async () => {
      const upload = await (await t.as(c.stranger)).post('/users/me/photo/upload-url');
      expect(upload.status).toBe(201);
      const res = await (await t.as(c.owner)).patch('/users/me').send({ photoPath: upload.body.path });
      expect(res.status).toBe(400);
      expect(await photoPath(c.owner)).toBeNull();
    });

    it('a user cannot point the photo at any other file', async () => {
      const res = await (
        await t.as(c.owner)
      )
        .patch('/users/me')
        .send({ photoPath: `orders/${c.owner}/00000000-0000-4000-8000-000000000000.jpg` });
      expect(res.status).toBe(400);
      expect(await photoPath(c.owner)).toBeNull();
    });

    it('a user can set and replace their own photo', async () => {
      const owner = await t.as(c.owner);
      for (let i = 0; i < 2; i++) {
        const upload = await owner.post('/users/me/photo/upload-url');
        expect((await owner.patch('/users/me').send({ photoPath: upload.body.path })).status).toBe(200);
        const me = await owner.get('/users/me');
        expect(me.body.photoUrl).toContain(upload.body.path);
      }
    });
  });

  describe('verification documents', () => {
    let ownerPaths: { documentFrontPath: string; documentBackPath: string; selfiePath: string };

    beforeAll(async () => {
      // Fixture professionals come verified; documents are sent before the approval.
      await t.prisma.professionalProfile.updateMany({ where: { userId: { in: [c.pro, c.rivalPro] } }, data: { verifiedAt: null } });
      const res = await (await t.as(c.pro)).post('/professionals/me/verification/upload-urls');
      expect(res.status).toBe(201);
      ownerPaths = {
        documentFrontPath: res.body.documentFront.path,
        documentBackPath: res.body.documentBack.path,
        selfiePath: res.body.selfie.path,
      };
    });

    afterAll(async () => {
      await t.prisma.professionalProfile.updateMany({ where: { userId: { in: [c.pro, c.rivalPro] } }, data: { verifiedAt: new Date() } });
    });

    it('a client without a professional profile cannot ask for upload links or submit documents', async () => {
      expect((await (await t.as(c.stranger)).post('/professionals/me/verification/upload-urls')).status).toBe(403);
      expect(
        (
          await (
            await t.as(c.stranger)
          )
            .post('/professionals/me/verification')
            .send({ cpf: TEST_CPF, birthDate: BIRTH_DATE, ...ownerPaths })
        ).status,
      ).toBe(403);
    });

    it("another professional cannot submit someone else's document files as their own", async () => {
      const res = await (
        await t.as(c.rivalPro)
      )
        .post('/professionals/me/verification')
        .send({ cpf: TEST_CPF, birthDate: BIRTH_DATE, ...ownerPaths });
      expect(res.status).toBe(400);
      expect(await t.prisma.verification.count({ where: { professionalId: c.rivalPro } })).toBe(0);
    });

    it('with SMS turned on, a professional whose phone is not confirmed cannot submit documents yet', async () => {
      const rules = BusinessRules as { PHONE_SMS_VERIFICATION: boolean };
      const before = rules.PHONE_SMS_VERIFICATION;
      rules.PHONE_SMS_VERIFICATION = true;
      await t.prisma.user.update({ where: { id: c.pro }, data: { phoneVerifiedAt: null } });
      try {
        const res = await (
          await t.as(c.pro)
        )
          .post('/professionals/me/verification')
          .send({ cpf: TEST_CPF, birthDate: BIRTH_DATE, ...ownerPaths });
        expect(res.status).toBe(409);
        expect(await t.prisma.verification.count({ where: { professionalId: c.pro } })).toBe(0);
      } finally {
        rules.PHONE_SMS_VERIFICATION = before;
        await t.prisma.user.update({ where: { id: c.pro }, data: { phoneVerifiedAt: new Date() } });
      }
    });

    it('files from different upload folders cannot be mixed', async () => {
      const other = await (await t.as(c.pro)).post('/professionals/me/verification/upload-urls');
      const res = await (
        await t.as(c.pro)
      )
        .post('/professionals/me/verification')
        .send({ cpf: TEST_CPF, birthDate: BIRTH_DATE, ...ownerPaths, selfiePath: other.body.selfie.path });
      expect(res.status).toBe(400);
    });

    describe('after the professional submits', () => {
      let verificationId: string;

      beforeAll(async () => {
        // SMS is off (BusinessRules.PHONE_SMS_VERIFICATION): an unconfirmed phone does not hold the documents back.
        expect(BusinessRules.PHONE_SMS_VERIFICATION).toBe(false);
        await t.prisma.user.update({ where: { id: c.pro }, data: { phoneVerifiedAt: null } });
        const res = await (
          await t.as(c.pro)
        )
          .post('/professionals/me/verification')
          .send({ cpf: TEST_CPF, birthDate: BIRTH_DATE, ...ownerPaths });
        await t.prisma.user.update({ where: { id: c.pro }, data: { phoneVerifiedAt: new Date() } });
        expect(res.status).toBe(201);
        verificationId = res.body.id;
      });

      it('the same CPF cannot be linked to a second account', async () => {
        const rival = await (await t.as(c.rivalPro)).post('/professionals/me/verification/upload-urls');
        const res = await (await t.as(c.rivalPro)).post('/professionals/me/verification').send({
          cpf: TEST_CPF,
          birthDate: BIRTH_DATE,
          documentFrontPath: rival.body.documentFront.path,
          documentBackPath: rival.body.documentBack.path,
          selfiePath: rival.body.selfie.path,
        });
        expect(res.status).toBe(409);
      });

      it.each([
        ['the professional who sent them', 'pro'],
        ['another professional', 'rivalPro'],
        ['a client', 'stranger'],
      ] as const)('%s cannot open the document files (admin only)', async (_label, who) => {
        const user = await t.as(c[who]);
        expect((await user.get(`/admin/verifications/${verificationId}/files`)).status).toBe(403);
        expect((await user.get('/admin/verifications')).status).toBe(403);
        expect((await user.post(`/admin/verifications/${verificationId}/review`).send({ decision: 'APPROVED' })).status).toBe(403);
      });

      it('an admin can open them', async () => {
        const admin = await c.fx.admin();
        const res = await (await t.as(admin, ADMIN_CLAIMS)).get(`/admin/verifications/${verificationId}/files`);
        expect(res.status).toBe(200);
        expect(res.body.selfie).toContain(ownerPaths.selfiePath);
      });

      it('the CPF is never returned, not even to its owner', async () => {
        const responses = [
          await (await t.as(c.pro)).get('/professionals/me'),
          await (await t.as(c.pro)).get('/users/me/export'),
          await (await t.as(c.stranger)).get(`/professionals/${c.pro}`),
        ];
        for (const res of responses) {
          expect(res.status).toBe(200);
          const body = JSON.stringify(res.body);
          expect(body).not.toContain('cpfEncrypted');
          expect(body).not.toContain('cpfHash');
          expect(body).not.toContain('52998224725');
        }
      });
    });
  });
});
