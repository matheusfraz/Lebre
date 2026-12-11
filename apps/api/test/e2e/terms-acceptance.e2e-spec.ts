import request from 'supertest';
import { CURRENT_LEGAL } from '../../src/modules/legal/legal-documents';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures } from '../support/fixtures';

/**
 * Sign-up asks to accept the Termos de Uso and the Política de Privacidade; a new version is asked again.
 * The texts are public, and only their current version can be accepted.
 */
describe('Terms acceptance', () => {
  let t: TestApp;
  let fx: Fixtures;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
  });

  afterAll(() => t.close());

  it('serves both texts without sign-in, and nothing else', async () => {
    const server = t.app.getHttpServer();
    for (const document of ['terms', 'privacy'] as const) {
      const res = await request(server).get(`/legal/${document}`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ document, version: CURRENT_LEGAL[document].version });
      expect(res.body.text.length).toBeGreaterThan(500);
    }
    expect((await request(server).get('/legal/marketing')).status).toBe(404);
  });

  it("fills the owner's CPF and address from the environment, or shows them as pending", async () => {
    const server = t.app.getHttpServer();
    const before = { doc: process.env.LEGAL_OWNER_DOCUMENT, addr: process.env.LEGAL_OWNER_ADDRESS };
    try {
      delete process.env.LEGAL_OWNER_DOCUMENT;
      delete process.env.LEGAL_OWNER_ADDRESS;
      const pending = (await request(server).get('/legal/terms')).body.text;
      expect(pending).toContain('CPF sob o nº [CPF], com endereço em [ENDEREÇO DE CONTATO]');
      expect(pending).not.toContain('{{');

      process.env.LEGAL_OWNER_DOCUMENT = '12345678901';
      process.env.LEGAL_OWNER_ADDRESS = 'Rua Exemplo, 1, Leopoldina (MG)';
      const filled = (await request(server).get('/legal/privacy')).body.text;
      expect(filled).toContain('CPF sob o nº 123.456.789-01, com endereço em Rua Exemplo, 1, Leopoldina (MG)');
    } finally {
      if (before.doc === undefined) delete process.env.LEGAL_OWNER_DOCUMENT;
      else process.env.LEGAL_OWNER_DOCUMENT = before.doc;
      if (before.addr === undefined) delete process.env.LEGAL_OWNER_ADDRESS;
      else process.env.LEGAL_OWNER_ADDRESS = before.addr;
    }
  });

  it('a new account has both pending until it accepts the current versions', async () => {
    const user = await fx.user('Nova');
    const api = await t.as(user);
    expect((await api.get('/users/me')).body.pendingConsents).toEqual(['terms', 'privacy']);

    expect((await api.post('/users/me/consents').send({ document: 'terms', version: CURRENT_LEGAL.terms.version })).status).toBe(201);
    expect((await api.get('/users/me')).body.pendingConsents).toEqual(['privacy']);
    expect((await api.post('/users/me/consents').send({ document: 'privacy', version: CURRENT_LEGAL.privacy.version })).status).toBe(201);
    expect((await api.get('/users/me')).body.pendingConsents).toEqual([]);

    const saved = await t.prisma.consent.findMany({ where: { userId: user } });
    expect(saved).toHaveLength(2);
    for (const c of saved) expect(c.createdAt).toBeInstanceOf(Date);
  });

  it('an older version is refused, and one accepted before a change is pending again', async () => {
    const user = await fx.user('Antiga');
    const api = await t.as(user);
    expect((await api.post('/users/me/consents').send({ document: 'terms', version: '2000-01-01' })).status).toBe(409);

    // Accepted an earlier text: the current one is still to accept.
    await t.prisma.consent.createMany({
      data: [
        { userId: user, document: 'terms', version: '2000-01-01' },
        { userId: user, document: 'privacy', version: CURRENT_LEGAL.privacy.version },
      ],
    });
    expect((await api.get('/users/me')).body.pendingConsents).toEqual(['terms']);
  });

  it('another person accepting does not count for this one', async () => {
    const a = await fx.user('A');
    const b = await fx.user('B');
    const apiA = await t.as(a);
    for (const document of ['terms', 'privacy'] as const) {
      await apiA.post('/users/me/consents').send({ document, version: CURRENT_LEGAL[document].version });
    }
    expect((await (await t.as(b)).get('/users/me')).body.pendingConsents).toEqual(['terms', 'privacy']);
  });
});
