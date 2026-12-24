# infra/fly

The API on Fly.io, gru region (São Paulo). The configuration is `apps/api/fly.toml`, the image is `apps/api/Dockerfile`, and the secrets live in Fly, never in the repository.

One machine is always on (`shared-cpu-1x`, 512 MB; the API uses about 140 MB idle): the scheduled jobs, the chat and the Asaas webhook need it awake. `NODE_ENV`, the Asaas address and the price are in `fly.toml`.

## First time

From the repository root, with [flyctl](https://fly.io/docs/flyctl/install/) installed:

1. `fly auth login`
2. `fly apps create lebre-api` (app names are unique in all of Fly: if it is taken, use another and change `app` in `fly.toml`).
3. Create `apps/api/.env.production` (ignored by git) with what differs from development:
   - `ASAAS_API_KEY`: the production key (`$aact_prod_...`), between single quotes.
   - `ASAAS_WEBHOOK_TOKEN`: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
   - `CORS_ORIGINS`: the address of the admin site, once it is published.
4. `node infra/fly/set-secrets.mjs --check`, then without `--check`. It never prints the values.
5. Deploy (below).
6. In Asaas, register a random Pix key (Pix > Minhas chaves): without one the Pix codes expire on the same day. Then, in Integrações > Webhooks, create a webhook to `https://<app>.fly.dev/webhooks/asaas` with the same token, API version 3, sequential, and the events the API uses: `PAYMENT_CREATED`, `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `PAYMENT_REFUNDED`, `PAYMENT_CREDIT_CARD_CAPTURE_REFUSED`, `PAYMENT_DELETED`, `PAYMENT_CHARGEBACK_REQUESTED`, `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED`.

## Deploy

```bash
pnpm --filter @lebre/api exec prisma migrate deploy   # only when there are new migrations
fly deploy . --config apps/api/fly.toml --ha=false
```

`--ha=false` keeps a single machine: the request limits and the chat live in its memory.

## Asaas customers from the sandbox

`subscriptions.asaas_customer_id` saved while testing on the sandbox does not exist in production, where Asaas would refuse the card registration. Clear those before the first production registration, and do not register cards from a development API connected to the production database.
