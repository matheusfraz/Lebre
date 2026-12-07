import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { Client } from 'pg';
import { API_ROOT, assertTestDatabase, baseDatabaseUrl, databaseName, testDatabaseUrl } from './test-env';

/** Recreates the test database and applies every migration, so each run starts empty. */
export default async function globalSetup(): Promise<void> {
  const testUrl = new URL(testDatabaseUrl());
  assertTestDatabase(testUrl);
  const name = databaseName(testUrl).replace(/"/g, '""');

  // Connect to the server's maintenance database to drop and create the test one.
  const admin = new URL(process.env.TEST_DATABASE_URL ? testUrl : baseDatabaseUrl());
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${name}"`);
  } finally {
    await client.end();
  }

  const prismaCli = join(dirname(require.resolve('prisma/package.json', { paths: [API_ROOT] })), 'build', 'index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: API_ROOT,
    env: { ...process.env, DATABASE_URL: testUrl.toString(), DIRECT_URL: testUrl.toString() },
    stdio: 'pipe',
  });
}
