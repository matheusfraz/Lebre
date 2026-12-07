import { createTestApp, type TestApp } from '../support/app';
import { buildCast, expectDenied } from '../support/scenario';

/** A valid CPF (check digits) used only in tests. */
const TEST_CPF = '529.982.247-25';

describe('Access control: addresses and verification documents', () => {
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
      expectDenied(await (await t.as(c.stranger)).patch(`/users/me/addresses/${c.ownerAddress}`).send({ text: 'Rua Trocada, 1' }));
      expect((await address())?.text).toBe('Rua do Dono, 10');
    });

    it('another user cannot delete the address', async () => {
      expectDenied(await (await t.as(c.stranger)).delete(`/users/me/addresses/${c.ownerAddress}`));
      expect(await address()).not.toBeNull();
    });

    it('a new address always belongs to whoever creates it', async () => {
      const res = await (await t.as(c.stranger))
        .post('/users/me/addresses')
        .send({ label: 'Casa', text: 'Rua Nova, 5', neighborhood: 'Centro', city: 'Leopoldina', latitude: -21.53, longitude: -42.64, userId: c.owner });
      // userId is not a field of the body: validation refuses it.
      expect(res.status).toBe(400);
    });

    it('the owner can change and delete their own address', async () => {
      const owner = await t.as(c.owner);
      expect((await owner.patch(`/users/me/addresses/${c.ownerAddress}`).send({ label: 'Trabalho' })).status).toBe(200);
      const extra = await t.prisma.address.create({
        data: { userId: c.owner, label: 'Outro', text: 'Rua Extra, 3', neighborhood: 'Centro', city: 'Leopoldina', latitude: -21.53, longitude: -42.64 },
      });
      expect((await owner.delete(`/users/me/addresses/${extra.id}`)).status).toBe(204);
    });
  });

  describe('verification documents', () => {
    let ownerPaths: { documentFrontPath: string; documentBackPath: string; selfiePath: string };

    beforeAll(async () => {
      const res = await (await t.as(c.pro)).post('/professionals/me/verification/upload-urls');
      expect(res.status).toBe(201);
      ownerPaths = {
        documentFrontPath: res.body.documentFront.path,
        documentBackPath: res.body.documentBack.path,
        selfiePath: res.body.selfie.path,
      };
    });

    it('a client without a professional profile cannot ask for upload links or submit documents', async () => {
      expect((await (await t.as(c.stranger)).post('/professionals/me/verification/upload-urls')).status).toBe(403);
      expect((await (await t.as(c.stranger)).post('/professionals/me/verification').send({ cpf: TEST_CPF, ...ownerPaths })).status).toBe(403);
    });

    it("another professional cannot submit someone else's document files as their own", async () => {
      const res = await (await t.as(c.rivalPro)).post('/professionals/me/verification').send({ cpf: TEST_CPF, ...ownerPaths });
      expect(res.status).toBe(400);
      expect(await t.prisma.verification.count({ where: { professionalId: c.rivalPro } })).toBe(0);
    });

    it('files from different upload folders cannot be mixed', async () => {
      const other = await (await t.as(c.pro)).post('/professionals/me/verification/upload-urls');
      const res = await (await t.as(c.pro))
        .post('/professionals/me/verification')
        .send({ cpf: TEST_CPF, ...ownerPaths, selfiePath: other.body.selfie.path });
      expect(res.status).toBe(400);
    });

    describe('after the professional submits', () => {
      let verificationId: string;

      beforeAll(async () => {
        const res = await (await t.as(c.pro)).post('/professionals/me/verification').send({ cpf: TEST_CPF, ...ownerPaths });
        expect(res.status).toBe(201);
        verificationId = res.body.id;
      });

      it('the same CPF cannot be linked to a second account', async () => {
        const rival = await (await t.as(c.rivalPro)).post('/professionals/me/verification/upload-urls');
        const res = await (await t.as(c.rivalPro)).post('/professionals/me/verification').send({
          cpf: TEST_CPF,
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
        const res = await (await t.as(admin)).get(`/admin/verifications/${verificationId}/files`);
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
