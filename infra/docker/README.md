# infra/docker

Local development database: Postgres 17 with PostGIS 3.5 (`postgis/postgis:17-3.5`).

The container reads its user, password, database and port from `apps/api/.env`
(`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`), so the
API's `DATABASE_URL` and `DIRECT_URL` must use the same values.

The default host port is **5433**, to avoid clashing with other local Postgres instances on 5432.

From the repository root:

```bash
pnpm db:up       # start the container and wait until it is healthy
pnpm db:migrate  # apply Prisma migrations (apps/api)
pnpm db:logs     # follow the database logs
pnpm db:down     # stop the container (data stays in the lebre-postgres-data volume)
```

To wipe the data: `docker compose --env-file apps/api/.env -f infra/docker/docker-compose.yml down -v`.
