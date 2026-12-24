# prisma

- `schema.prisma`: the data model (about 25 tables).
- `migrations/`: versioned migrations created by `prisma migrate dev`.
- `seed.mts`: the service categories every environment needs (`pnpm db:seed`, idempotent). No users or demo data.
- `test-data.mts`: test data for trying the app by hand (professionals in every category, clients, finished jobs and their reviews). `pnpm db:test-data` creates it, `pnpm db:test-data:remove` removes it. Every test user has an e-mail `@teste.lebre.invalid`, exists only in the app's tables (no Supabase Auth account, so no e-mail is sent) and is removed with everything tied to it. Never run it in production.
- `subscription-test.mts`: tries the subscription end to end on the development computer with the Asaas sandbox, standing in for its webhook, which cannot reach localhost. `pnpm subscription:test setup`, then `start`, `pay`, `late`, `end`, `status` or `reset` with the e-mail of the account. Refuses anything but the sandbox.
- `sql/postgis.sql`: what Prisma cannot express: the PostGIS extension, `geography(Point)` columns generated from latitude/longitude, GiST indexes and check constraints.

The first migration (`migrations/*_init`) already includes everything in `sql/postgis.sql`.
The schema declares the generated columns (`dbgenerated`) and GiST indexes, so later
`prisma migrate dev` runs do not try to drop them.

```bash
pnpm exec prisma migrate dev --name <change>   # new migration
pnpm exec prisma migrate deploy                # apply in production
pnpm db:seed                                   # categories, after the first deploy
pnpm db:test-data                              # test data (dev only); db:test-data:remove deletes it
```
