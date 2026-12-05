# infra

Tudo que configura ambientes, fora do código dos apps.

- `supabase/`: projeto Supabase (Auth, Storage, extensões)
- `fly/`: configuração da API no Fly.io
- `docker/`: imagem da API
- `scripts/`: scripts de apoio (seed, backup, setup local)

O CI fica em `.github/workflows` na raiz.
