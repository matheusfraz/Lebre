import { createTestApp, type TestApp } from '../support/app';
import { buildCast, expectDenied } from '../support/scenario';

describe('Access control: the categories a professional serves', () => {
  let t: TestApp;
  let c: Awaited<ReturnType<typeof buildCast>>;
  let otherCategory: string;
  let thirdCategory: string;

  beforeAll(async () => {
    t = await createTestApp();
    c = await buildCast(t);
    // The outsider's single category, which no one else serves.
    [otherCategory] = await categoriesOf(c.outsiderPro);
    thirdCategory = (await t.prisma.category.create({ data: { name: `Jardinagem ${Date.now()}`, slug: `jardinagem-${Date.now()}` } })).id;
  });

  afterAll(() => t.close());

  const categoriesOf = async (userId: string) =>
    (await t.prisma.professionalCategory.findMany({ where: { professionalId: userId } })).map((pc) => pc.categoryId).sort();

  it('a client without a professional profile cannot set categories', async () => {
    expectDenied(await (await t.as(c.owner)).put('/professionals/me/categories').send({ categoryIds: [c.category] }));
    expect(await t.prisma.professionalCategory.count({ where: { professionalId: c.owner } })).toBe(0);
  });

  it('a professional changes only their own categories, and their profile shows them', async () => {
    const res = await (
      await t.as(c.outsiderPro)
    )
      .put('/professionals/me/categories')
      .send({ categoryIds: [otherCategory, thirdCategory, thirdCategory] });
    expect(res.status).toBe(200);
    expect(await categoriesOf(c.outsiderPro)).toEqual([otherCategory, thirdCategory].sort());
    expect(await categoriesOf(c.pro)).toEqual([c.category]);

    const profile = await (await t.as(c.owner)).get(`/professionals/${c.outsiderPro}`);
    expect(profile.status).toBe(200);
    expect(profile.body.categories.map((x: { category: { id: string } }) => x.category.id).sort()).toEqual(
      [otherCategory, thirdCategory].sort(),
    );
  });

  it('an unknown or inactive category is refused and nothing changes', async () => {
    const before = await categoriesOf(c.outsiderPro);
    const unknown = await (
      await t.as(c.outsiderPro)
    )
      .put('/professionals/me/categories')
      .send({ categoryIds: ['00000000-0000-4000-8000-000000000000'] });
    expect(unknown.status).toBe(400);

    const inactive = await t.prisma.category.create({
      data: { name: `Inativa ${Date.now()}`, slug: `inativa-${Date.now()}`, active: false },
    });
    const res = await (await t.as(c.outsiderPro)).put('/professionals/me/categories').send({ categoryIds: [otherCategory, inactive.id] });
    expect(res.status).toBe(400);
    expect(await categoriesOf(c.outsiderPro)).toEqual(before);
  });

  it('more than 3 categories are refused and nothing changes', async () => {
    const before = await categoriesOf(c.outsiderPro);
    const fourth = await t.prisma.category.create({ data: { name: `Quarta ${Date.now()}`, slug: `quarta-${Date.now()}` } });
    const res = await (
      await t.as(c.outsiderPro)
    )
      .put('/professionals/me/categories')
      .send({ categoryIds: [otherCategory, thirdCategory, c.category, fourth.id] });
    expect(res.status).toBe(400);
    expect(await categoriesOf(c.outsiderPro)).toEqual(before);
  });

  it('at least one category is required', async () => {
    expect((await (await t.as(c.outsiderPro)).put('/professionals/me/categories').send({ categoryIds: [] })).status).toBe(400);
  });
});
