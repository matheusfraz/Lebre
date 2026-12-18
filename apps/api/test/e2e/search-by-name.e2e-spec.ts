import { randomUUID } from 'node:crypto';
import { BusinessRules } from '../../src/config/business-rules';
import { createTestApp, type TestApp } from '../support/app';
import { Fixtures } from '../support/fixtures';

/**
 * Search bar of the home screen: professionals by name, accents and case aside, from any city. Every professional
 * account for now (NAME_SEARCH.VERIFIED_ONLY off), never suspended ones; nobody blocked either way; never an address.
 */
describe('Search professionals by name', () => {
  let t: TestApp;
  let fx: Fixtures;

  beforeAll(async () => {
    t = await createTestApp();
    fx = new Fixtures(t);
  });

  afterAll(() => t.close());

  /** A surname no other test uses, so each test sees only its own professionals. */
  const surname = () => `Zq${randomUUID().slice(0, 6)}`;

  const named = async (category: string, name: string, city: 'Leopoldina' | 'Juiz de Fora' = 'Leopoldina') => {
    const id = await fx.professional(category, 'Profissional', city);
    await t.prisma.user.update({ where: { id }, data: { name } });
    return id;
  };

  type Result = { id: string; name: string; city: string; categories: { id: string }[] };
  const search = async (viewer: string, q: string) => {
    const res = await (await t.as(viewer)).get('/professionals/search').query({ q });
    expect(res.status).toBe(200);
    return res.body as Result[];
  };

  it('finds by part of the name, accents and case aside, from any city, names starting with it first', async () => {
    const category = await fx.category();
    const s = surname();
    const joao = await named(category, `João ${s}`, 'Juiz de Fora');
    const maria = await named(category, `Maria ${s} Joãozinho`);
    const client = await fx.user();

    const found = await search(client, `JOAO ${s}`.toLowerCase());
    expect(found.map((p) => p.id)).toEqual([joao]);
    expect(found[0]).toMatchObject({ city: 'Juiz de Fora', categories: [{ id: category }] });
    expect(found[0]).not.toHaveProperty('address');

    // "joao" is in both names: the one that starts with it comes first.
    const both = (await search(client, 'joao')).filter((p) => p.name.includes(s)).map((p) => p.id);
    expect(both).toEqual([joao, maria]);
    expect((await search(client, s.toUpperCase())).map((p) => p.id).sort()).toEqual([joao, maria].sort());
  });

  it('shows unverified and lapsed professionals for now, never suspended ones, deleted accounts or the viewer', async () => {
    const category = await fx.category();
    const s = surname();
    const listed = await named(category, `Listado ${s}`);
    const busy = await named(category, `Ocupado ${s}`);
    await t.prisma.professionalProfile.update({ where: { userId: busy }, data: { status: 'BUSY' } });
    const unverified = await named(category, `Pendente ${s}`);
    await t.prisma.professionalProfile.update({ where: { userId: unverified }, data: { verifiedAt: null } });
    const lapsed = await named(category, `Vencido ${s}`);
    await t.prisma.subscription.update({ where: { professionalId: lapsed }, data: { trialEndsAt: new Date(Date.now() - 86_400_000) } });
    const suspended = await named(category, `Suspenso ${s}`);
    await t.prisma.professionalProfile.update({
      where: { userId: suspended },
      data: { suspendedUntil: new Date(Date.now() + 86_400_000) },
    });
    const deleted = await named(category, `Excluido ${s}`);
    await t.prisma.user.update({ where: { id: deleted }, data: { deletedAt: new Date() } });

    // NAME_SEARCH.VERIFIED_ONLY is off at launch: pending verification and lapsed subscriptions still show.
    expect(BusinessRules.NAME_SEARCH.VERIFIED_ONLY).toBe(false);
    expect((await search(await fx.user(), s)).map((p) => p.id).sort()).toEqual([listed, busy, unverified, lapsed].sort());
    expect((await search(listed, s)).map((p) => p.id).sort()).toEqual([busy, unverified, lapsed].sort());
  });

  it('hides professionals blocked either way', async () => {
    const category = await fx.category();
    const s = surname();
    const blockedByClient = await named(category, `Bloqueado ${s}`);
    const blockedTheClient = await named(category, `Bloqueou ${s}`);
    const other = await named(category, `Outro ${s}`);
    const client = await fx.user();

    expect((await (await t.as(client)).put(`/users/${blockedByClient}/block`)).status).toBe(200);
    expect((await (await t.as(blockedTheClient)).put(`/users/${client}/block`)).status).toBe(200);

    expect((await search(client, s)).map((p) => p.id)).toEqual([other]);
  });

  it('needs at least 2 letters and treats % and _ as plain text', async () => {
    const client = await fx.user();
    expect((await (await t.as(client)).get('/professionals/search').query({ q: ' a ' })).status).toBe(400);
    expect(await search(client, '%%')).toEqual([]);
    expect(await search(client, '__')).toEqual([]);
  });
});
