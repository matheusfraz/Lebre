import { SupabaseStorageService } from '../../src/integrations/supabase/supabase-storage.service';
import { ADMIN_CLAIMS, createTestApp, type TestApp } from '../support/app';
import type { FakeStorageService } from '../support/fake-storage';
import { Fixtures } from '../support/fixtures';

/** "Trabalhos feitos": up to 4 photos of finished work on a professional's profile, reported by clients and deleted by the admin. */
describe('Work photos', () => {
  let t: TestApp;
  let fx: Fixtures;
  let storage: FakeStorageService;
  type Agent = Awaited<ReturnType<TestApp['as']>>;
  type Photo = { id: string; caption: string | null; thumbUrl: string; url: string };

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
    storage = t.app.get<FakeStorageService>(SupabaseStorageService);
  });

  afterAll(() => t.close());

  const ROUTE = '/professionals/me/work-photos';
  const upload = async (as: Agent) => {
    const { path } = (await as.post(`${ROUTE}/upload-url`)).body as { path: string };
    storage.files.set(path, new Date());
    return path;
  };
  const files = async (as: Agent) => ({ photoPath: await upload(as), thumbPath: await upload(as) });
  const add = async (as: Agent, caption?: string) => as.post(ROUTE).send({ ...(await files(as)), caption });
  const pro = async () => {
    const id = await fx.professional(await fx.category(), 'Ana Pintora');
    return { id, as: await t.as(id) };
  };
  const shown = async (as: Agent, id: string) => (await as.get(`/professionals/${id}`)).body.workPhotos as Photo[];

  it('show on the profile in the order they were added, with addresses and never the stored paths', async () => {
    const { id, as } = await pro();
    const client = await t.as(await fx.user());
    expect(await shown(client, id)).toEqual([]);

    const first = await add(as, '  Pintura de sala, 2 dias ');
    expect(first.status).toBe(201);
    expect((await add(as, '   ')).status).toBe(201);
    const photos = await shown(client, id);
    expect(photos.map((p) => p.caption)).toEqual(['Pintura de sala, 2 dias', null]);
    expect(photos[0]).toEqual(first.body);
    expect(photos[0].url).not.toBe(photos[0].thumbUrl);
    expect(photos[0].url).toContain(`/public/work/${id}/`);
    const mine = (await as.get('/professionals/me')).body;
    expect(mine.workPhotos).toEqual(photos);
    expect(JSON.stringify(mine)).not.toMatch(/photoPath|thumbPath/);
  });

  it('are 4 at most, also when sent at the same time', async () => {
    const { id, as } = await pro();
    const sent = [];
    for (let i = 0; i < 6; i++) sent.push(await files(as));
    const answers = await Promise.all(sent.map((body) => as.post(ROUTE).send(body)));
    expect(answers.map((r) => r.status).sort()).toEqual([201, 201, 201, 201, 409, 409]);
    expect(answers.find((r) => r.status === 409)!.body.code).toBe('work_photo_limit');

    const [photo] = await shown(as, id);
    expect((await as.delete(`${ROUTE}/${photo.id}`)).status).toBe(200);
    expect((await add(as)).status).toBe(201);
    expect(await shown(as, id)).toHaveLength(4);
  });

  it('take only files of the professional, once each, and a caption of up to 60 letters', async () => {
    const { as } = await pro();
    const other = await pro();
    const mine = await files(as);
    const theirs = await files(other.as);
    const post = async (body: object) => (await as.post(ROUTE).send(body)).status;
    expect(await post({ ...mine, thumbPath: theirs.thumbPath })).toBe(400);
    expect(await post({ ...mine, thumbPath: mine.photoPath })).toBe(400);
    expect(await post({ photoPath: mine.photoPath })).toBe(400);
    expect(await post({ ...mine, photoPath: `work/${other.id}/../x.jpg` })).toBe(400);
    expect(await post({ ...mine, caption: 'x'.repeat(61) })).toBe(400);
    expect(await post(mine)).toBe(201);
    expect(await post(mine)).toBe(400);
    // Clients have no work to show.
    const client = await t.as(await fx.user());
    expect((await client.post(`${ROUTE}/upload-url`)).status).toBe(403);
    expect((await client.post(ROUTE).send(mine)).status).toBe(403);
  });

  it('change caption and are deleted, with both files, only by their owner', async () => {
    const { id, as } = await pro();
    const other = await pro();
    const sent = await files(as);
    const { id: photo } = (await as.post(ROUTE).send(sent)).body as Photo;

    expect((await other.as.patch(`${ROUTE}/${photo}`).send({ caption: 'Meu' })).status).toBe(404);
    expect((await other.as.delete(`${ROUTE}/${photo}`)).status).toBe(404);
    expect((await as.patch(`${ROUTE}/${photo}`).send({ caption: 'Fachada' })).body.caption).toBe('Fachada');
    expect((await as.patch(`${ROUTE}/${photo}`).send({ caption: '' })).body.caption).toBeNull();
    expect(storage.files.has(sent.photoPath)).toBe(true);

    expect((await as.delete(`${ROUTE}/${photo}`)).status).toBe(200);
    expect((await as.delete(`${ROUTE}/${photo}`)).status).toBe(404);
    expect(await shown(as, id)).toEqual([]);
    expect([sent.photoPath, sent.thumbPath].some((p) => storage.files.has(p))).toBe(false);
  });

  it('are reported by a client and deleted by the admin from the report, which goes to the history', async () => {
    const { id, as } = await pro();
    const other = await pro();
    const sent = await files(as);
    const photo = (await as.post(ROUTE).send({ ...sent, caption: 'Portão' })).body as Photo;
    const client = await t.as(await fx.user('Cliente'));
    const report = (body: object, target = id) => client.post(`/users/${target}/reports`).send({ reason: 'WORK_PHOTO', ...body });
    expect((await report({})).status).toBe(400);
    expect((await report({ workPhotoId: photo.id }, other.id)).status).toBe(404);
    expect((await report({ workPhotoId: photo.id, details: 'Não é dela' })).status).toBe(201);
    expect((await client.get('/users/me/reports')).body[0].reason).toBe('WORK_PHOTO');

    expect((await client.delete(`/admin/reports/${id}/work-photo`)).status).toBe(403);
    const admin = await t.as(await fx.admin(), ADMIN_CLAIMS);
    type Row = { id: string; targetId: string; status: string; workPhoto: Photo | null };
    const row = async () => ((await admin.get('/admin/reports')).body as Row[]).find((r) => r.targetId === id)!;
    const open = await row();
    expect(open.workPhoto).toEqual(photo);

    const remove = () => admin.delete(`/admin/reports/${open.id}/work-photo`);
    expect((await remove()).status).toBe(200);
    expect((await remove()).status).toBe(404);
    expect(await shown(client, id)).toEqual([]);
    expect(storage.files.has(sent.photoPath) || storage.files.has(sent.thumbPath)).toBe(false);
    expect(await row()).toMatchObject({ status: 'OPEN', workPhoto: null });
    const history = (await admin.get('/admin/actions')).body as { action: string; subjectId: string }[];
    expect(history).toContainEqual(expect.objectContaining({ action: 'report.work_photo_deleted', subjectId: id }));
  });

  it('are deleted with the account', async () => {
    const { id, as } = await pro();
    const sent = await files(as);
    expect((await as.post(ROUTE).send(sent)).status).toBe(201);
    expect((await as.delete('/users/me')).status).toBe(204);
    expect(await t.prisma.workPhoto.count({ where: { professionalId: id } })).toBe(0);
    expect(storage.files.has(sent.photoPath) || storage.files.has(sent.thumbPath)).toBe(false);
  });
});
