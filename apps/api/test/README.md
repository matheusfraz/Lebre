# test

End-to-end API tests: the real `AppModule` (guards, validation, services, Postgres) answering HTTP requests.

- `access-control/`: every route checks who is asking. A user never reads or changes another user's order, quote, booking, conversation, message, review, address or verification documents, and every route refuses requests without a valid token.
- `e2e/`: the whole order flow, order → quotes → accept → service → completion → reviews, plus each way to cancel, and account deletion (what is erased, what stays for the other side, refused while a service is booked), and warnings, suspensions and bans.

## Running

```powershell
pnpm db:up
pnpm --filter @lebre/api test
```

The tests use their own database: `TEST_DATABASE_URL` (environment or `apps/api/.env`, normally `lebre_test` on the local Docker Postgres), or else the `DATABASE_URL` database with a `_test` suffix. It is dropped, created and migrated before every run, so the development data is never touched. The setup refuses any database whose name does not end in `_test`, and any server that is not this machine (so a hosted database such as Supabase is never used); `ALLOW_REMOTE_TEST_DATABASE=1` lifts the host check for a CI database on purpose.

Only these things differ from production (see `support/app.ts`): Supabase Storage is replaced by a fake that returns fake URLs, Asaas by a fake that keeps the customers, subscriptions and charges it creates and declines the sandbox's declined cards (it can also lose an answer, as a timeout would), the Supabase Auth admin API by a fake that records deleted users and review sign-ins (it can be told to fail once), Expo Push by a fake that records what would ring each phone (it can refuse a token), Apple's token and revoke endpoints by a fake that records revoked tokens (it can be told to fail once), the App Store and Google Play by fakes that keep the purchases and sign the notifications, the scheduled jobs are off, and the API trusts a test signing key instead of Supabase's public keys, so the tests can sign in as any user.

Jest runs with `--experimental-vm-modules` because NestJS and jose ship as ES modules only.
