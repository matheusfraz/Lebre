import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { SupabaseAuthAdminService } from '../../src/integrations/supabase/supabase-auth-admin.service';
import { ADMIN_CLAIMS, createTestApp, type TestApp } from '../support/app';
import type { FakeAuthAdminService } from '../support/fake-auth-admin';
import { Fixtures } from '../support/fixtures';

/**
 * The admin site (apps/admin): only an account with is_admin AND its e-mail on ADMIN_EMAILS gets in, and only
 * after the authenticator app code. It shows the numbers of the app, the requests to become a verified
 * professional and the reports, and keeps a history of what the admin did.
 */
describe('Admin site', () => {
  let t: TestApp;
  let fx: Fixtures;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
  });

  afterAll(() => t.close());

  /** A professional who sent documents and waits for the review. */
  async function pendingVerification() {
    const category = await fx.category();
    const pro = await fx.professional(category, 'Novo profissional');
    await t.prisma.professionalProfile.update({ where: { userId: pro }, data: { verifiedAt: null } });
    const v = await t.prisma.verification.create({
      data: {
        professionalId: pro,
        documentFrontPath: `verification/${pro}/front.jpg`,
        documentBackPath: `verification/${pro}/back.jpg`,
        selfiePath: `verification/${pro}/selfie.jpg`,
      },
    });
    return { pro, verificationId: v.id };
  }

  describe('e-mail code', () => {
    const ask = (email: string, ip = '10.0.0.1') =>
      request(t.app.getHttpServer()).post('/admin/sign-in-code').set('X-Forwarded-For', ip).send({ email });
    const sent = () => t.app.get<SupabaseAuthAdminService, FakeAuthAdminService>(SupabaseAuthAdminService).emailCodes;
    const flush = () => new Promise((r) => setTimeout(r, 20));

    // As behind the hosting's proxy (main.ts), so each test can ask from its own address.
    beforeAll(() => {
      (t.app.getHttpAdapter().getInstance() as { set: (k: string, v: unknown) => void }).set('trust proxy', true);
    });

    it('goes out only to an existing admin account on ADMIN_EMAILS, with the same answer for every e-mail', async () => {
      const admin = await fx.admin();
      await t.prisma.user.update({ where: { id: admin }, data: { email: ADMIN_CLAIMS.email } });
      const notAdmin = await fx.user();
      await t.prisma.user.update({ where: { id: notAdmin }, data: { email: 'cliente-codigo@teste.lebre.invalid' } });
      const before = sent().length;

      const answers = [
        await ask('ninguem@teste.lebre.invalid'), // no account
        await ask('cliente-codigo@teste.lebre.invalid'), // account, not admin
        await ask('  ADMIN@teste.lebre.invalid '), // admin: spaces and capitals do not matter
      ];
      await flush();
      for (const res of answers) {
        expect(res.status).toBe(202);
        expect(res.body).toEqual({ sent: true });
      }
      expect(sent().slice(before)).toEqual([ADMIN_CLAIMS.email]);

      // is_admin taken away: no code any more.
      await t.prisma.user.update({ where: { id: admin }, data: { isAdmin: false } });
      await ask(ADMIN_CLAIMS.email!, '10.0.0.2');
      await flush();
      expect(sent().slice(before)).toHaveLength(1);
      await t.prisma.user.update({ where: { id: admin }, data: { email: null } });
    });

    it('refuses what is not an e-mail and stops after 5 tries in 15 minutes from the same place', async () => {
      expect((await ask('isso nao e email', '10.0.0.3')).status).toBe(400);
      for (let i = 0; i < 4; i++) expect((await ask(`x${i}@teste.lebre.invalid`, '10.0.0.3')).status).toBe(202);
      expect((await ask('y@teste.lebre.invalid', '10.0.0.3')).status).toBe(429);
    });
  });

  describe('who gets in', () => {
    it('an ordinary account cannot use any admin route', async () => {
      const user = await t.as(await fx.user(), { email: 'cliente@teste.lebre.invalid', aal: 'aal2' });
      for (const path of [
        '/admin/session',
        '/admin/dashboard',
        '/admin/verifications',
        '/admin/reports',
        '/admin/feedback',
        '/admin/sanctions',
        '/admin/actions',
      ]) {
        expect((await user.get(path)).status).toBe(403);
      }
    });

    it('is_admin without the e-mail on ADMIN_EMAILS is not admin', async () => {
      const admin = await fx.admin();
      const res = await (await t.as(admin, { email: 'outro@teste.lebre.invalid', aal: 'aal2' })).get('/admin/dashboard');
      expect(res.status).toBe(403);
      // No e-mail in the token at all.
      expect((await (await t.as(admin, { aal: 'aal2' })).get('/admin/dashboard')).status).toBe(403);
    });

    it('the e-mail on ADMIN_EMAILS without is_admin is not admin', async () => {
      const user = await fx.user();
      expect((await (await t.as(user, ADMIN_CLAIMS)).get('/admin/dashboard')).status).toBe(403);
    });

    it('a deleted admin account is refused', async () => {
      const admin = await fx.admin();
      await t.prisma.user.update({ where: { id: admin }, data: { deletedAt: new Date() } });
      expect((await (await t.as(admin, ADMIN_CLAIMS)).get('/admin/session')).status).toBe(401);
    });

    it('without the authenticator app code, only the session route answers, and says the code is missing', async () => {
      const admin = await fx.admin();
      const agent = await t.as(admin, { email: ADMIN_CLAIMS.email });

      const session = await agent.get('/admin/session');
      expect(session.status).toBe(200);
      expect(session.body).toMatchObject({ id: admin, mfa: false });

      for (const path of ['/admin/dashboard', '/admin/users', '/admin/verifications', '/admin/reports', '/admin/actions', '/admin/queue']) {
        const res = await agent.get(path);
        expect(res.status).toBe(403);
        expect(res.body.code).toBe('mfa_required');
      }
    });

    it('with both and the code, everything answers', async () => {
      const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
      expect((await admin.get('/admin/session')).body.mfa).toBe(true);
      for (const path of ['/admin/dashboard', '/admin/verifications', '/admin/reports', '/admin/actions']) {
        expect((await admin.get(path)).status).toBe(200);
      }
    });
  });

  describe('dashboard', () => {
    it('counts accounts and active professionals, leaving out deleted accounts', async () => {
      const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
      const before = (await admin.get('/admin/dashboard')).body;

      const category = await fx.category();
      await fx.user('Cliente novo');
      const deleted = await fx.user('Apagado');
      await t.prisma.user.update({ where: { id: deleted }, data: { deletedAt: new Date() } });
      await fx.professional(category, 'Ativo');
      // Not active: not verified yet, free period over, and suspended.
      const unverified = await fx.professional(category, 'Sem verificação');
      await t.prisma.professionalProfile.update({ where: { userId: unverified }, data: { verifiedAt: null } });
      const expired = await fx.professional(category, 'Período grátis acabou');
      await t.prisma.subscription.update({ where: { professionalId: expired }, data: { trialEndsAt: new Date(Date.now() - 86_400_000) } });
      const suspended = await fx.professional(category, 'Suspenso');
      await t.prisma.professionalProfile.update({ where: { userId: suspended }, data: { status: 'SUSPENDED' } });

      const after = (await admin.get('/admin/dashboard')).body;
      expect(after.accounts.total - before.accounts.total).toBe(5);
      expect(after.accounts.last7Days - before.accounts.last7Days).toBe(5);
      expect(after.accounts.clientsOnly - before.accounts.clientsOnly).toBe(1);
      expect(after.accounts.professionals - before.accounts.professionals).toBe(4);
      expect(after.professionals.active - before.professionals.active).toBe(1);
      expect(after.professionals.suspended - before.professionals.suspended).toBe(1);
      expect(after.professionals.notVerified - before.professionals.notVerified).toBe(1);
      expect(after.byCity.find((c: { city: string }) => c.city === 'Leopoldina, MG').professionals).toBeGreaterThanOrEqual(4);
    });
  });

  describe('accounts table', () => {
    type Row = { id: string; name: string; professional: { verified: boolean } | null };
    const ids = (body: { items: Row[] }) => body.items.map((u) => u.id);

    it('searches by name or e-mail (accents and case aside), filters professional / client and pages, without deleted accounts', async () => {
      const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
      const tag = randomUUID().slice(0, 6);
      const client = await fx.user(`Joao Tabela${tag}`);
      await t.prisma.user.update({ where: { id: client }, data: { name: `João Tabela${tag}`, email: `joao-${tag}@teste.lebre.invalid` } });
      const pro = await fx.professional(await fx.category(), `Tabela${tag} Profissional`);
      const deleted = await fx.user(`Tabela${tag} Apagado`);
      await t.prisma.user.update({ where: { id: deleted }, data: { deletedAt: new Date() } });

      const all = (await admin.get(`/admin/users?q=TABELA${tag}`)).body;
      expect(all.total).toBe(2);
      expect(ids(all)).toEqual([pro, client]); // newest first
      expect(all.items[0]).toMatchObject({
        city: 'Leopoldina, MG',
        professional: { verified: true },
        suspendedUntil: null,
        bannedAt: null,
      });
      expect(all.items[1].professional).toBeNull();

      expect(ids((await admin.get(`/admin/users?q=joao tabela${tag}`)).body)).toEqual([client]);
      expect(ids((await admin.get(`/admin/users?q=joao-${tag}@`)).body)).toEqual([client]);
      expect(ids((await admin.get(`/admin/users?q=tabela${tag}&type=professional`)).body)).toEqual([pro]);
      expect(ids((await admin.get(`/admin/users?q=tabela${tag}&type=client`)).body)).toEqual([client]);
      expect((await admin.get('/admin/users?q=%25')).status).toBe(200); // "%" is a plain character, not "anything"

      const page2 = (await admin.get(`/admin/users?q=tabela${tag}&page=2&pageSize=1`)).body;
      expect(page2).toMatchObject({ total: 2, page: 2, pageSize: 1 });
      expect(ids(page2)).toEqual([client]);
    });

    it('counts sign-ups per day, month or year for the period picked, matching the account list of the same days', async () => {
      const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
      const chart = async (range: string) => (await admin.get(`/admin/signups?range=${range}`)).body;

      const week = await chart('7d');
      expect(week.unit).toBe('day');
      expect(week.buckets).toHaveLength(7);
      expect(week.buckets[6].start).toBe(week.to);
      expect(week.buckets[0].start).toBe(week.from);
      expect((await chart('30d')).buckets).toHaveLength(30);
      const year = await chart('12m');
      expect(year.unit).toBe('month');
      expect(year.buckets).toHaveLength(12);
      expect(year.buckets.every((b: { start: string }) => b.start.endsWith('-01'))).toBe(true);
      const all = await chart('all');
      expect(all.from).toBeNull();
      expect(['month', 'year']).toContain(all.unit);

      // A new client and a new professional today; a deleted account never counts.
      const before = await chart('7d');
      await fx.user('Novo da semana');
      await fx.professional(await fx.category(), 'Profissional da semana');
      const gone = await fx.user('Apagado da semana');
      await t.prisma.user.update({ where: { id: gone }, data: { deletedAt: new Date() } });
      const after = await chart('7d');
      expect(after.total.accounts - before.total.accounts).toBe(2);
      expect(after.total.professionals - before.total.professionals).toBe(1);
      expect(after.buckets[6].accounts - before.buckets[6].accounts).toBe(2);

      // The list of the same period has the same total as the chart.
      const list = (await admin.get(`/admin/users?from=${after.from}&to=${after.to}&pageSize=1`)).body;
      expect(list.total).toBe(after.total.accounts);
      expect((await admin.get('/admin/users?from=2026-02-30x')).status).toBe(400);
      expect((await admin.get('/admin/signups?range=5y')).status).toBe(400);
    });

    it('counts a sign-up late in the evening on its Brasília day and month', async () => {
      const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
      const tag = randomUUID().slice(0, 6);
      const late = await fx.user(`Mes${tag}`);
      // 01:30 UTC on Dec 1 is still Nov 30 in Brasília.
      await t.prisma.user.update({ where: { id: late }, data: { createdAt: new Date('2026-12-01T01:30:00Z') } });
      expect((await admin.get(`/admin/users?from=2026-11-01&to=2026-11-30&q=mes${tag}`)).body.total).toBe(1);
      expect((await admin.get(`/admin/users?from=2026-12-01&q=mes${tag}`)).body.total).toBe(0);
    });

    it('shows the accounts of one day of the chart (Brasília time) and refuses a day that is not a date', async () => {
      const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
      const tag = randomUUID().slice(0, 6);
      const late = await fx.user(`Dia${tag}`);
      // 01:30 UTC on Dec 2 is still Dec 1 in Brasília.
      await t.prisma.user.update({ where: { id: late }, data: { createdAt: new Date('2026-12-02T01:30:00Z') } });

      expect(ids((await admin.get(`/admin/users?day=2026-12-01&q=dia${tag}`)).body)).toEqual([late]);
      expect((await admin.get(`/admin/users?day=2026-12-02&q=dia${tag}`)).body.total).toBe(0);
      expect((await admin.get('/admin/users?day=2026-13-01')).status).toBe(400);
      expect((await admin.get('/admin/users?type=admin')).status).toBe(400);
    });
  });

  describe('requests to become a professional', () => {
    it('lists the pending ones without the document paths, and opening the files goes to the history', async () => {
      const adminId = await fx.admin();
      const admin = await t.as(adminId, ADMIN_CLAIMS);
      const { pro, verificationId } = await pendingVerification();

      const list = (await admin.get('/admin/verifications')).body as Record<string, unknown>[];
      const item = list.find((v) => v.id === verificationId);
      expect(item).toMatchObject({ status: 'PENDING', professional: { city: 'Leopoldina, MG', user: { id: pro } } });
      expect((item!.professional as { categories: string[] }).categories).toHaveLength(1);
      expect(JSON.stringify(item)).not.toContain('front.jpg');

      const files = await admin.get(`/admin/verifications/${verificationId}/files`);
      expect(files.status).toBe(200);
      expect(files.body.selfie).toContain('selfie.jpg');

      const history = (await admin.get('/admin/actions')).body as Record<string, unknown>[];
      expect(history[0]).toMatchObject({ action: 'verification.files_opened', targetId: verificationId, subjectId: pro, adminId });
    });

    it('approving verifies the professional; it leaves the pending list and goes to the history', async () => {
      const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
      const { pro, verificationId } = await pendingVerification();

      const res = await admin.post(`/admin/verifications/${verificationId}/review`).send({ decision: 'APPROVED' });
      expect(res.status).toBe(201);
      expect(res.body.documentFrontPath).toBeUndefined();
      expect((await t.prisma.professionalProfile.findUniqueOrThrow({ where: { userId: pro } })).verifiedAt).not.toBeNull();

      expect(((await admin.get('/admin/verifications')).body as { id: string }[]).some((v) => v.id === verificationId)).toBe(false);
      const reviewed = (await admin.get('/admin/verifications').query({ status: 'REVIEWED' })).body as { id: string; status: string }[];
      expect(reviewed.find((v) => v.id === verificationId)?.status).toBe('APPROVED');
      expect((await admin.get('/admin/actions')).body[0]).toMatchObject({ action: 'verification.approved', subjectId: pro });

      // Twice is refused.
      expect(
        (await admin.post(`/admin/verifications/${verificationId}/review`).send({ decision: 'REJECTED', reason: 'Foto' })).status,
      ).toBe(400);
    });

    it('refusing needs a reason, which goes to the history', async () => {
      const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
      const { pro, verificationId } = await pendingVerification();

      expect((await admin.post(`/admin/verifications/${verificationId}/review`).send({ decision: 'REJECTED' })).status).toBe(400);
      const res = await admin
        .post(`/admin/verifications/${verificationId}/review`)
        .send({ decision: 'REJECTED', reason: 'Selfie borrada' });
      expect(res.status).toBe(201);
      expect((await t.prisma.professionalProfile.findUniqueOrThrow({ where: { userId: pro } })).verifiedAt).toBeNull();
      expect((await admin.get('/admin/actions')).body[0]).toMatchObject({ action: 'verification.rejected', note: 'Selfie borrada' });
    });
  });

  describe('reports', () => {
    it('lists open reports with how many the person got, and closing one records who and why', async () => {
      const adminId = await fx.admin();
      const admin = await t.as(adminId, ADMIN_CLAIMS);
      const target = await fx.user('Denunciado');
      const first = await fx.user('Autor');
      const second = await fx.user('Outro autor');
      await (await t.as(first)).post(`/users/${target}/reports`).send({ reason: 'SCAM', details: 'Pediu Pix adiantado' });
      await (await t.as(second)).post(`/users/${target}/reports`).send({ reason: 'HARASSMENT' });

      const open = (
        (await admin.get('/admin/reports')).body as { id: string; targetId: string; reason: string; reportedByPeople: number }[]
      ).filter((r) => r.targetId === target);
      expect(open).toHaveLength(2);
      expect(open.every((r) => r.reportedByPeople === 2)).toBe(true);
      const scam = open.find((r) => r.reason === 'SCAM')!;

      expect((await admin.patch(`/admin/reports/${scam.id}`).send({ status: 'OPEN' })).status).toBe(400);
      const closed = await admin.patch(`/admin/reports/${scam.id}`).send({ status: 'REVIEWED', note: 'Avisei o usuário' });
      expect(closed.status).toBe(200);
      expect(closed.body).toMatchObject({ status: 'REVIEWED', reviewerId: adminId, resolutionNote: 'Avisei o usuário' });
      expect((await admin.patch(`/admin/reports/${scam.id}`).send({ status: 'DISMISSED' })).status).toBe(409);

      expect(((await admin.get('/admin/reports')).body as { id: string }[]).some((r) => r.id === scam.id)).toBe(false);
      expect(((await admin.get('/admin/reports').query({ status: 'CLOSED' })).body as { id: string }[]).some((r) => r.id === scam.id)).toBe(
        true,
      );
      expect((await admin.get('/admin/actions')).body[0]).toMatchObject({
        action: 'report.reviewed',
        subjectId: target,
        note: 'Avisei o usuário',
      });
      expect((await admin.patch(`/admin/reports/${randomUUID()}`).send({ status: 'DISMISSED' })).status).toBe(404);
    });
  });
});
