# prisma

- `schema.prisma`: the data model (about 25 tables).
- `migrations/`: versioned migrations created by `prisma migrate dev`.
- `sql/postgis.sql`: what Prisma cannot express: the PostGIS extension, `geography(Point)` columns generated from latitude/longitude, GiST indexes and check constraints.

First migration:

```bash
pnpm exec prisma migrate dev --create-only --name init
# add the statements from sql/postgis.sql to the generated migration.sql, then:
pnpm exec prisma migrate dev
```
