# infra

Everything that configures environments, outside the apps' code.

- `supabase/`: Supabase project (Auth, Storage, extensions)
- `fly/`: Fly.io configuration for the API
- `docker/`: API image and local Postgres
- `scripts/`: support scripts (seed, backup, local setup)

CI lives in `.github/workflows` at the root.
