# infra

Everything that configures environments, outside the apps' code.

- `supabase/`: Supabase project (Auth, Storage, extensions)
- `aws/`: publishing the API on Amazon Lightsail
- `docker/`: API image and local Postgres
- `scripts/`: support scripts (seed, backup, local setup)

CI lives in `.github/workflows` at the root.
