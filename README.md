# Lebre

Mobile app to find trusted service professionals nearby (electricians, painters, plumbers, bricklayers and more), with the price agreed before the job.

TypeScript monorepo, from the app to the server, managed with **pnpm workspaces** and **Turborepo**.

## Structure

```
apps/
  mobile/        React Native + Expo app (client and professional), organized by feature
  api/           NestJS API, one module per domain, Prisma + raw SQL for PostGIS
  admin/         Admin website (React + Vite): professional verification, reports, dashboard
packages/
  shared/        Shared types, enums, business constants and validation (app and API)
  config/        Shared tool configuration (tsconfig, ESLint, Prettier)
assets/          Brand (logo) and source design files
docs/            Architecture, decision records, flows, design and guides
infra/           Supabase, AWS, Docker and operations scripts
.github/         CI/CD (GitHub Actions)
```

## Stack

| Layer | Choice |
| --- | --- |
| App | React Native + Expo, built and published with EAS |
| API | NestJS (Node, TypeScript) on Amazon Lightsail, São Paulo region (sa-east-1) |
| Database | Postgres + PostGIS managed by Supabase |
| Data access | Prisma, with raw SQL for search and ranking queries |
| Auth | Supabase Auth (6-digit e-mail code; SMS to confirm a professional's phone, switched off for now), token verified by the API |
| Files | Supabase Storage, with signed URLs created by the API |
| Real time | Socket.IO in NestJS |
| Scheduled jobs | @nestjs/schedule (waves, deadlines, push) |
| Push | Expo Push |
| Billing | Asaas (professional subscription) |

Details in [docs/architecture](docs/architecture).

## Getting started

```bash
pnpm install
cp apps/api/.env.example apps/api/.env   # then fill in the values
pnpm db:up                               # Postgres 17 + PostGIS in Docker (port 5433)
pnpm db:migrate                          # apply the Prisma migrations
pnpm --filter @lebre/api dev
```

The API docs (Swagger) are served at `http://localhost:3000/docs` outside production.

## Checks

```bash
pnpm format       # Prettier rewrites the files (pnpm format:check only reports)
pnpm lint         # ESLint for the whole repository (eslint.config.mjs)
pnpm typecheck
pnpm --filter @lebre/api test
```

GitHub Actions runs all of them on every pull request and on `main` ([.github/workflows/ci.yml](.github/workflows/ci.yml)), with the API tests on a Postgres + PostGIS of its own, plus the API build and an Android bundle of the app.
