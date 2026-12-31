import { config } from 'dotenv';
import { resolve } from 'node:path';

/** Base URL of the fake Supabase project. Nothing is ever sent there: auth keys and storage are replaced in tests. */
export const TEST_SUPABASE_URL = 'http://supabase.test';

export const API_ROOT = resolve(__dirname, '../..');

/**
 * Tests never touch the development database: they use `TEST_DATABASE_URL` (from the environment or
 * apps/api/.env), or the database of DATABASE_URL with a `_test` suffix, on the same server.
 */
export function testDatabaseUrl(): string {
  const explicit = process.env.TEST_DATABASE_URL ?? config({ path: resolve(API_ROOT, '.env'), quiet: true }).parsed?.TEST_DATABASE_URL;
  const url = explicit ? new URL(explicit) : withTestSuffix(baseDatabaseUrl());
  assertTestDatabase(url);
  // Sessions in UTC, as on Supabase and in CI. Dates are stored without a time zone (UTC, written by Prisma), and the
  // raw SQL compares them with now(): the local Docker Postgres runs in America/Sao_Paulo (infra/docker), where now()
  // reads 3 hours behind, so a free period that ended 2 hours ago still counted as running.
  if (!url.searchParams.has('options')) url.searchParams.set('options', '-c TimeZone=UTC');
  return url.toString();
}

/** Connection to the development database, used only to create or drop the test database. */
export function baseDatabaseUrl(): URL {
  const fromFile = config({ path: resolve(API_ROOT, '.env'), quiet: true }).parsed?.DATABASE_URL;
  const value = fromFile ?? process.env.DATABASE_URL;
  if (!value) throw new Error('Set DATABASE_URL in apps/api/.env (or TEST_DATABASE_URL) to run the tests');
  return new URL(value);
}

export function databaseName(url: URL): string {
  return decodeURIComponent(url.pathname.replace(/^\//, ''));
}

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'];

/**
 * The test database is dropped and recreated on every run: it must end with `_test` and live on this
 * machine (the local Docker Postgres), never on a hosted server such as Supabase.
 * `ALLOW_REMOTE_TEST_DATABASE=1` lifts the host check, for a CI database on purpose.
 */
export function assertTestDatabase(url: URL): void {
  if (!databaseName(url).endsWith('_test')) {
    throw new Error(`Refusing to run tests on "${databaseName(url)}": the test database name must end with _test`);
  }
  if (!LOCAL_HOSTS.includes(url.hostname) && process.env.ALLOW_REMOTE_TEST_DATABASE !== '1') {
    throw new Error(
      `Refusing to run tests on ${url.hostname}: tests drop and recreate their database, so it must be local. ` +
        'Set TEST_DATABASE_URL in apps/api/.env to the local Docker Postgres (see .env.example).',
    );
  }
}

function withTestSuffix(base: URL): URL {
  const url = new URL(base);
  url.pathname = `/${databaseName(base)}_test`;
  return url;
}

/** Environment for the API under test. Values from apps/api/.env are overridden or blanked here. */
export function applyTestEnv(): void {
  const databaseUrl = testDatabaseUrl();
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl,
    DIRECT_URL: databaseUrl,
    SUPABASE_URL: TEST_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: '',
    ASAAS_API_URL: 'http://asaas.test',
    ASAAS_API_KEY: '',
    // Off in the app, but the code stays and is tested.
    SUBSCRIPTION_METHODS: 'CARD,PIX',
    ASAAS_WEBHOOK_TOKEN: '',
    EXPO_ACCESS_TOKEN: '',
    GOOGLE_GEOCODING_API_KEY: '',
    // Fixed test-only keys (32 bytes), so CPF encryption and the CPF lookup hash work.
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    DATA_ENCRYPTION_KEY_ID: 'k1',
    DATA_ENCRYPTION_OLD_KEYS: '',
    DATA_HASH_KEY: Buffer.alloc(32, 2).toString('base64'),
    // The admin e-mail the tests' admin tokens carry (ADMIN_CLAIMS in app.ts).
    ADMIN_EMAILS: 'admin@teste.lebre.invalid',
    APPLE_TEAM_ID: '',
    APPLE_KEY_ID: '',
    APPLE_PRIVATE_KEY: '',
    // Both stores on. Nothing reaches them: support/fake-app-store.ts and support/fake-google-play.ts answer.
    APP_STORE_ISSUER_ID: 'issuer',
    APP_STORE_KEY_ID: 'key',
    APP_STORE_PRIVATE_KEY: 'unused',
    APP_STORE_APP_ID: '1234567890',
    GOOGLE_PLAY_CLIENT_EMAIL: 'api@lebre-test.iam.gserviceaccount.com',
    GOOGLE_PLAY_PRIVATE_KEY: 'unused',
    GOOGLE_PLAY_PUSH_EMAIL: 'push@lebre-test.iam.gserviceaccount.com',
    GOOGLE_PLAY_PUSH_AUDIENCE: 'https://api.lebre.test/webhooks/google',
    GOOGLE_PLAY_PACKAGE: 'com.lebre.app',
    STORE_TEST_PURCHASES: 'true',
    STORE_TESTER_EMAILS: '',
    // The App Store review account (test/e2e/social-sign-in.e2e-spec.ts).
    REVIEW_ACCOUNT_EMAIL: 'revisao@teste.lebre.invalid',
    REVIEW_ACCOUNT_PIN: '246810',
  });
}
