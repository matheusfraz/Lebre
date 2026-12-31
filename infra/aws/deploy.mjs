// Publishes the API on Amazon Lightsail (see README.md here), without printing any secret.
//   node infra/aws/deploy.mjs --check   only says what is set and what is missing
//   node infra/aws/deploy.mjs           builds the image, sends it and publishes a new version
// Needs Docker running, the AWS CLI v2 signed in, and the container service already created.
// apps/api/.env.production wins over apps/api/.env, so production has its own Asaas key while
// development stays on the Asaas sandbox. Neither file is ever committed.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const SERVICE = 'lebre-api';
const REGION = 'sa-east-1';
const IMAGE = 'lebre-api:production';

/** What is not secret and differs from development. */
const SETTINGS = {
  NODE_ENV: 'production',
  PORT: '3000',
  // Proxies in front of the API on Lightsail. Checked against the live service: see README.md.
  TRUST_PROXY_HOPS: '1',
  ASAAS_API_URL: 'https://api.asaas.com/v3',
  SUBSCRIPTION_PRICE_STANDARD: '25',
  // Ways to pay through Asaas offered in the app. None: the subscription goes through the stores.
  SUBSCRIPTION_METHODS: '',
};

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
  'APP_STORE_ISSUER_ID',
  'APP_STORE_KEY_ID',
  'APP_STORE_PRIVATE_KEY',
  'APP_STORE_APP_ID',
  'GOOGLE_PLAY_CLIENT_EMAIL',
  'GOOGLE_PLAY_PRIVATE_KEY',
  'GOOGLE_PLAY_PUSH_EMAIL',
  'GOOGLE_PLAY_PUSH_AUDIENCE',
  'STORE_TEST_PURCHASES',
  'STORE_TESTER_EMAILS',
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
if (production.CORS_ORIGINS) names.push('CORS_ORIGINS');
console.log(`Set: ${names.join(', ')}`);
if (problems.length) {
  console.error(`Not ready:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
if (process.argv.includes('--check')) {
  console.log('Ready to publish.');
  process.exit(0);
}

/** Runs a command and returns its output. On failure only the error text is shown, never the output. */
function run(command, args, { input, show = false } = {}) {
  const result = spawnSync(command, args, {
    input,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    stdio: ['pipe', show ? 'inherit' : 'pipe', show ? 'inherit' : 'pipe'],
  });
  if (result.error || result.status !== 0) {
    console.error(`Failed: ${command} ${args.slice(0, 2).join(' ')}\n${result.error?.message ?? result.stderr ?? ''}`);
    process.exit(1);
  }
  return result.stdout ?? '';
}
const lightsail = (...args) => JSON.parse(run('aws', ['lightsail', ...args, '--region', REGION, '--output', 'json']));

// Fails here, before the long build, when the service does not exist or the sign-in has expired.
const [service] = lightsail('get-container-services', '--service-name', SERVICE).containerServices;

// One plain image: with the provenance record Docker sends an index, and its digest is not the image's.
run('docker', ['build', '--platform', 'linux/amd64', '--provenance=false', '-f', 'apps/api/Dockerfile', '-t', IMAGE, '.'], {
  show: true,
});

const { registryLogin } = lightsail('create-container-service-registry-login');
const remote = `${registryLogin.registry}/sr:${SERVICE}`;
run('docker', ['login', '-u', registryLogin.username, '--password-stdin', registryLogin.registry], { input: registryLogin.password });
let pushed;
try {
  run('docker', ['tag', IMAGE, remote]);
  pushed = run('docker', ['push', remote]);
} finally {
  run('docker', ['logout', registryLogin.registry]);
}
const digest = /digest: (sha256:[0-9a-f]{64})/.exec(pushed)?.[1];
if (!digest) {
  console.error('Docker did not say the digest of the image it sent.');
  process.exit(1);
}
const { containerImage } = lightsail('register-container-image', '--service-name', SERVICE, '--label', 'api', '--digest', digest);

const deployment = {
  serviceName: SERVICE,
  containers: {
    api: {
      image: containerImage.image,
      ports: { 3000: 'HTTP' },
      environment: { ...Object.fromEntries(names.map((name) => [name, values[name]])), ...SETTINGS },
    },
  },
  publicEndpoint: {
    containerName: 'api',
    containerPort: 3000,
    healthCheck: { path: '/health', intervalSeconds: 30, timeoutSeconds: 5, unhealthyThreshold: 3 },
  },
};
// Through a private file deleted right after: the values never appear in the command line or on the screen.
const dir = mkdtempSync(join(tmpdir(), 'lebre-deploy-'));
let version;
try {
  const file = join(dir, 'deployment.json');
  writeFileSync(file, JSON.stringify(deployment), { mode: 0o600 });
  const args = ['lightsail', 'create-container-service-deployment', '--cli-input-json', `file://${file}`];
  // The answer repeats every value, so only the version number is asked for.
  const query = ['--query', 'containerService.nextDeployment.version', '--output', 'text', '--region', REGION];
  const result = spawnSync('aws', [...args, ...query], { encoding: 'utf8' });
  if (result.status === 0) version = result.stdout.trim();
  else console.error('AWS refused the deployment.');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (!version) process.exit(1);
console.log(`Version ${version} is being published at ${service.url} (it takes a few minutes).`);
