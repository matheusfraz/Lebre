import { config } from 'dotenv';
import { resolve } from 'node:path';

/** Base URL of the fake Supabase project. Nothing is ever sent there: auth keys and storage are replaced in tests. */
export const TEST_SUPABASE_URL = 'http://supabase.test';

export const API_ROOT = resolve(__dirname, '../..');

/**
 * Tests never touch the development database: they use `TEST_DATABASE_URL`, or the database of
 * DATABASE_URL (apps/api/.env) with a `_test` suffix, on the same server.
 */
export function testDatabaseUrl(): string {
  const explicit = process.env.TEST_DATABASE_URL;
  const url = explicit ? new URL(explicit) : withTestSuffix(baseDatabaseUrl());
  assertTestDatabase(url);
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

export function assertTestDatabase(url: URL): void {
  if (!databaseName(url).endsWith('_test')) {
    throw new Error(`Refusing to run tests on "${databaseName(url)}": the test database name must end with _test`);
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
    ASAAS_WEBHOOK_TOKEN: '',
    EXPO_ACCESS_TOKEN: '',
    GOOGLE_GEOCODING_API_KEY: '',
    // Fixed test-only keys (32 bytes), so CPF encryption and the CPF lookup hash work.
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
    DATA_ENCRYPTION_KEY_ID: 'k1',
    DATA_ENCRYPTION_OLD_KEYS: '',
    DATA_HASH_KEY: Buffer.alloc(32, 2).toString('base64'),
  });
}
