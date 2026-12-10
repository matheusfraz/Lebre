# prisma

- `schema.prisma`: the data model (about 25 tables).
- `migrations/`: versioned migrations created by `prisma migrate dev`.
- `seed.mts`: the service categories every environment needs (`pnpm db:seed`, idempotent). No users or demo data.
- `sql/postgis.sql`: what Prisma cannot express: the PostGIS extension, `geography(Point)` columns generated from latitude/longitude, GiST indexes and check constraints.

The first migration (`migrations/*_init`) already includes everything in `sql/postgis.sql`.
The schema declares the generated columns (`dbgenerated`) and GiST indexes, so later
`prisma migrate dev` runs do not try to drop them.

```bash
pnpm exec prisma migrate dev --name <change>   # new migration
pnpm exec prisma migrate deploy                # apply in production
pnpm db:seed                                   # categories, after the first deploy
```
