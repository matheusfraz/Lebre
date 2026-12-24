// Sends the API's secrets from the .env files to Fly.io, without printing them.
//   node infra/fly/set-secrets.mjs --check   only says what is set and what is missing
//   node infra/fly/set-secrets.mjs           sends them (needs `fly auth login` first)
// apps/api/.env.production wins over apps/api/.env, so production has its own Asaas key while
// development stays on the Asaas sandbox. Neither file is ever committed.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const apiDir = new URL('../../apps/api/', import.meta.url);
const read = (name) => {
  const file = new URL(name, apiDir);
  return existsSync(file) ? parseEnv(readFileSync(file, 'utf8').replace(/\r/g, '')) : {};
};
const production = read('.env.production');
const values = { ...read('.env'), ...production };

const REQUIRED = [
  'DATABASE_URL',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'ASAAS_API_KEY',
  'ASAAS_WEBHOOK_TOKEN',
  'DATA_ENCRYPTION_KEY',
  'DATA_HASH_KEY',
];
const OPTIONAL = [
  'SUPABASE_BUCKET_PUBLIC',
  'SUPABASE_BUCKET_PRIVATE',
  'ADMIN_EMAILS',
  'EXPO_ACCESS_TOKEN',
  'GOOGLE_GEOCODING_API_KEY',
  'LEGAL_OWNER_DOCUMENT',
  'LEGAL_OWNER_ADDRESS',
  'DATA_ENCRYPTION_KEY_ID',
  'DATA_ENCRYPTION_OLD_KEYS',
  'APPLE_TEAM_ID',
  'APPLE_KEY_ID',
  'APPLE_PRIVATE_KEY',
  'APPLE_CLIENT_ID',
  'REVIEW_ACCOUNT_EMAIL',
  'REVIEW_ACCOUNT_PIN',
];

const problems = REQUIRED.filter((name) => !values[name]).map((name) => `${name} is missing`);
// Only from .env.production: the key in .env is the sandbox one, and the API here talks to the real Asaas.
if (!production.ASAAS_API_KEY?.startsWith('$aact_prod_')) {
  problems.push('ASAAS_API_KEY in apps/api/.env.production must be the production key (starts with $aact_prod_)');
}
if ((values.ASAAS_WEBHOOK_TOKEN ?? '').length < 32) problems.push('ASAAS_WEBHOOK_TOKEN must have at least 32 characters');
if (/localhost|127\.0\.0\.1/.test(values.DATABASE_URL ?? '')) problems.push('DATABASE_URL points to this computer');

const names = [...REQUIRED, ...OPTIONAL].filter((name) => values[name]);
// The admin site's production address; the development one (.env) is not sent.
if (production.CORS_ORIGINS) {
  names.push('CORS_ORIGINS');
}
console.log(`Set: ${names.join(', ')}`);
if (problems.length) {
  console.error(`Not ready:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
if (process.argv.includes('--check')) {
  console.log('Ready to send.');
  process.exit(0);
}

const config = fileURLToPath(new URL('fly.toml', apiDir));
// Through standard input: the values never appear in the command line or on the screen.
const input = names.map((name) => `${name}=${values[name]}`).join('\n');
const result = spawnSync('fly', ['secrets', 'import', '--config', config], { input, stdio: ['pipe', 'inherit', 'inherit'] });
if (result.error) console.error(`Could not run fly: ${result.error.message}`);
process.exit(result.status ?? 1);
