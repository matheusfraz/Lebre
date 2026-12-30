# apps/api

Lebre API in NestJS. All business rules live here; the app never talks to the database directly.

- Runs in a Docker container on **Amazon Lightsail**, São Paulo region (sa-east-1), next to Supabase (see `infra/aws`).
- Verifies the Supabase Auth token (JWT) on every request and on the WebSocket, using the project's public keys (JWKS).
- Accesses Postgres with Prisma, and uses raw SQL for the search and ranking queries (and PostGIS for the address points).

## Layout

```
src/
  modules/      One NestJS module per domain (controller, service, DTOs)
  common/       Guards, decorators, shared DTOs and types
  config/       Environment validation and business rules
  database/     Prisma service, transactions and advisory locks
  integrations/ External service clients (Supabase Storage, Asaas, Expo Push, geocoding, encryption)
  realtime/     Socket.IO gateway
  generated/    Prisma client (generated, not committed)
prisma/         schema, migrations, PostGIS SQL and the seed (service categories)
test/           End-to-end and access-control tests
```

## Running locally

```bash
cp .env.example .env              # fill in the values
pnpm install                      # also generates the Prisma client
pnpm prisma:migrate               # needs a Postgres with PostGIS (see prisma/README.md)
pnpm db:seed                      # the service categories; safe to run again (upsert by slug)
pnpm dev
```

Swagger docs: `http://localhost:3000/docs`. Health check: `GET /health`.

A new database (local or Supabase) starts empty: run `pnpm db:seed` once after the migrations, or the app shows no categories. The seed creates only the categories, never users or demo data; to add a category, add it to `prisma/seed.mts` and run it again.

## Modules

| Module | Routes |
| --- | --- |
| auth | `GET /auth/session` and the global auth and roles guards |
| users | `/users/me`, addresses, devices, consents, export and deletion |
| legal | `GET /legal/terms` and `GET /legal/privacy` (public): current text and version |
| categories | `GET /categories` (public), admin create and update |
| professionals | become a professional, profile, categories, search, public profile, verification |
| ranking | no routes: score, first and second wave, metrics |
| orders | create, list, available orders, detail, cancel, renew, demand alert |
| quotes | send, list, accept, reject, withdraw |
| bookings | list, detail, done, confirm, not-done, incidents, contest, cancel |
| reviews | review a completed booking, list a user's reviews |
| conversations | conversations, messages, chat photos |
| safety | block, unblock, blocked users, report a user |
| subscriptions | subscription, card activation, plan change, cancel, Asaas webhook |
| notifications | notification history and preferences; push queue |
| admin | no-quote queue, verifications, demand report, reports |
| jobs | scheduled cycles (every minute, 15 min, hour and day) |
