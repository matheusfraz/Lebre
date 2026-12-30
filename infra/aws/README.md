# infra/aws

The API on an Amazon Lightsail container service, `sa-east-1` (São Paulo), next to the Supabase database. The image is `apps/api/Dockerfile` and `deploy.mjs` publishes it.

One node is always on (`nano`: 512 MB, US$ 7 a month before taxes; the API uses about 140 MB idle): the scheduled jobs, the chat and the Asaas webhook need it awake. Never raise the scale above 1: the request limits and the chat live in its memory. HTTPS and the public address come with the service.

## First time

1. Create the account through the [advanced sign-up](https://signin.aws.amazon.com/signup?request_type=register): the other one puts accounts from Brazil in Ohio, with no way to change the region. On the Free plan AWS charges nothing, but it **closes the account after 6 months**, so move to the paid plan before that.
2. Install the [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) and sign in.
3. Create `apps/api/.env.production` (ignored by git) with what differs from development:
   - `ASAAS_API_KEY`: the production key (`$aact_prod_...`), between single quotes.
   - `ASAAS_WEBHOOK_TOKEN`: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
   - `CORS_ORIGINS`: the address of the admin site, once it is published.
4. `aws lightsail create-container-service --service-name lebre-api --power nano --scale 1 --region sa-east-1`. It is charged from here until the service is deleted, even when disabled.
5. Publish (below), then check `TRUST_PROXY_HOPS` (below).
6. In Asaas, register a random Pix key (Pix > Minhas chaves): without one the Pix codes expire on the same day. Then, in Integrações > Webhooks, create a webhook to `https://<address>/webhooks/asaas` with the same token, API version 3, sequential, and the events the API uses: `PAYMENT_CREATED`, `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `PAYMENT_REFUNDED`, `PAYMENT_CREDIT_CARD_CAPTURE_REFUSED`, `PAYMENT_DELETED`, `PAYMENT_CHARGEBACK_REQUESTED`, `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED`.

## Publish

With Docker running, from the repository root:

```bash
pnpm --filter @lebre/api exec prisma migrate deploy   # only when there are new migrations
node infra/aws/deploy.mjs --check                     # what is set, never the values
node infra/aws/deploy.mjs
```

When a new version does not start, Lightsail keeps the previous one on the air: check that the newest version is `ACTIVE`, not only that the address answers. During the change the two versions run together for a moment.

The secrets are part of the deployment and can be read by whoever can sign in to the AWS account (`get-container-service-deployments` shows them: never paste its output anywhere). Protect the account with two-step verification.

## Client address

`TRUST_PROXY_HOPS` (in `deploy.mjs`) is how many proxies stand between the client and the API. It decides `request.ip`, used by the limits for signed-out requests and sent to Asaas with the card. Too high and a client can invent its address; too low and everyone shares one. After the first publication, compare it with the `X-Forwarded-For` that really arrives.

## Asaas customers from the sandbox

`subscriptions.asaas_customer_id` saved while testing on the sandbox does not exist in production, where Asaas would refuse the card registration. Clear those before the first production registration, and do not register cards from a development API connected to the production database.
