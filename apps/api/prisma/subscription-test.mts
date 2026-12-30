/**
 * Tries the subscription end to end on the development computer, against the Asaas SANDBOX: no real money, and no
 * need for the API to be on the internet. Asaas cannot reach localhost, so this script brings its notice: it pays the
 * charge in the sandbox, reads it back, and sends the API the same webhook Asaas would, with the same token.
 *
 *   pnpm --filter @lebre/api subscription:test setup            fills in what apps/api/.env needs; restart the API after
 *   pnpm --filter @lebre/api subscription:test start <e-mail>   ends the free period now, so card and Pix charge today
 *   pnpm --filter @lebre/api subscription:test pay <e-mail>     pays the open charge and tells the API
 *   pnpm --filter @lebre/api subscription:test late <e-mail>    makes the open charge overdue and tells the API
 *   pnpm --filter @lebre/api subscription:test end <e-mail>     after cancelling: ends the days already paid now
 *   pnpm --filter @lebre/api subscription:test status <e-mail>  shows where the subscription is
 *   pnpm --filter @lebre/api subscription:test reset <e-mail>   back to the free period, with nothing chosen
 *
 * `start`, `end` and `reset` change that account's row in the database of apps/api/.env. Refuses to run unless Asaas is the
 * sandbox and the API is on this computer.
 */
import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'dotenv';
import pg from 'pg';
import { BusinessRules } from '../src/config/business-rules.ts';

const SANDBOX = 'https://api-sandbox.asaas.com/v3';
const API = `http://127.0.0.1:${process.env.PORT || 3000}`;
/** Where Expo serves the app in the browser. */
const WEB_APP = 'http://localhost:8081';

interface Charge {
  id: string;
  status: string;
  value: number;
  dueDate: string;
  subscription: string;
  customer: string;
  deleted?: boolean;
}

interface Row {
  id: string;
  status: string;
  billing_method: string | null;
  asaas_subscription_id: string | null;
  next_charge_at: Date | null;
  access_until: Date | null;
}

/** The webhook event Asaas sends for each status of a charge. */
const EVENT_OF: Record<string, string> = { CONFIRMED: 'PAYMENT_CONFIRMED', RECEIVED: 'PAYMENT_RECEIVED', OVERDUE: 'PAYMENT_OVERDUE' };

const [command, email] = process.argv.slice(2);

try {
  assertSandbox();
  if (command === 'setup') setup();
  else if (email && ['start', 'pay', 'late', 'end', 'status', 'reset'].includes(command)) await onAccount(email.trim().toLowerCase());
  else
    throw new Error(
      'Use: subscription:test setup | start <e-mail> | pay <e-mail> | late <e-mail> | end <e-mail> | status <e-mail> | reset <e-mail>',
    );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

function assertSandbox() {
  if (process.env.NODE_ENV === 'production') throw new Error('Not in production.');
  if (process.env.ASAAS_API_URL?.replace(/\/$/, '') !== SANDBOX) throw new Error(`ASAAS_API_URL is not the sandbox (${SANDBOX}).`);
  const key = process.env.ASAAS_API_KEY ?? '';
  if (!key) throw new Error('ASAAS_API_KEY is empty in apps/api/.env.');
  if (key.includes('_prod_')) throw new Error('ASAAS_API_KEY is a production key. Use the sandbox one.');
}

/** Adds the webhook token (random, for this computer only) and lets the app in the browser call the API. */
function setup() {
  const file = new URL('../.env', import.meta.url);
  const text = readFileSync(file, 'utf8');
  const values = parse(text);
  const changes: Record<string, string> = {};
  if ((values.ASAAS_WEBHOOK_TOKEN ?? '').length < 32) changes.ASAAS_WEBHOOK_TOKEN = randomBytes(32).toString('hex');
  const origins = (values.CORS_ORIGINS ?? '').split(',').filter(Boolean);
  if (!origins.includes(WEB_APP)) changes.CORS_ORIGINS = [...origins, WEB_APP].join(',');

  const lines = text.split('\n');
  for (const [name, value] of Object.entries(changes)) {
    // The last one is the one that counts when a name is repeated.
    const at = lines.findLastIndex((line) => line.startsWith(`${name}=`));
    if (at >= 0) lines[at] = `${name}=${value}${lines[at].endsWith('\r') ? '\r' : ''}`;
    else lines.push(`${name}=${value}`);
  }
  const names = Object.keys(changes);
  if (names.length) writeFileSync(file, lines.join('\n'));
  console.log(names.length ? `Set in apps/api/.env: ${names.join(', ')}. Restart the API.` : 'apps/api/.env is ready.');
}

async function onAccount(address: string) {
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error('Set DIRECT_URL in apps/api/.env');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  const db = new pg.Client({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: false } });
  await db.connect();
  try {
    const find = async () => {
      const { rows } = await db.query<Row>(
        `SELECT s.id, s.status, s.billing_method, s.asaas_subscription_id, s.next_charge_at, s.access_until
           FROM subscriptions s JOIN users u ON u.id = s.professional_id WHERE lower(u.email) = $1`,
        [address],
      );
      if (rows.length !== 1) throw new Error(`No professional with the e-mail ${address}.`);
      return rows[0];
    };
    const row = await find();

    if (command === 'start') {
      if (row.asaas_subscription_id) throw new Error('This account already chose how to pay. Run reset first.');
      await db.query(
        `UPDATE subscriptions SET status = 'TRIAL', trial_ends_at = now() AT TIME ZONE 'utc', access_until = NULL,
                overdue_since = NULL, activation_started_at = NULL WHERE id = $1`,
        [row.id],
      );
      console.log('The free period of this account is over. In the app, choose card or Pix: the charge is for today.');
    } else if (command === 'end') {
      if (row.status !== 'CANCELLED') throw new Error('Cancel the subscription in the app first.');
      await db.query(`UPDATE subscriptions SET access_until = now() AT TIME ZONE 'utc' WHERE id = $1`, [row.id]);
      console.log('The days already paid are over. Open the Trabalho tab in the app.');
    } else if (command === 'reset') {
      await reset(db, row);
      console.log('Back to the free period, with nothing chosen.');
    } else if (command !== 'status') {
      await settle(row, command === 'pay' ? 'confirm' : 'overdue');
    }
    show(await find());
  } finally {
    await db.end();
  }
}

/** Pays (or lets go overdue) the open charge in the sandbox and brings the API the notice. */
async function settle(row: Row, action: 'confirm' | 'overdue') {
  if (!row.asaas_subscription_id) throw new Error('This account has not chosen card or Pix yet.');
  const page = await asaas<{ data: Charge[] }>('GET', `/subscriptions/${row.asaas_subscription_id}/payments?limit=100`);
  const open = page.data.filter((c) => !c.deleted).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const payable = action === 'confirm' ? ['PENDING', 'OVERDUE'] : ['PENDING'];
  let charge = open.find((c) => payable.includes(c.status));
  if (charge) {
    await asaas('POST', `/sandbox/payment/${charge.id}/${action}`);
    charge = await asaas<Charge>('GET', `/payments/${charge.id}`);
  } else {
    // A card due today is charged by Asaas on the spot: nothing to pay, only the notice is missing.
    charge = open.findLast((c) => (action === 'confirm' ? ['CONFIRMED', 'RECEIVED'] : ['OVERDUE']).includes(c.status));
  }
  if (!charge) throw new Error('No open charge in Asaas.');
  const event = EVENT_OF[charge.status];
  if (!event) throw new Error(`Asaas answered with the charge as ${charge.status}. Try again in a minute.`);
  console.log(`Asaas: charge of R$ ${charge.value} due ${charge.dueDate} is ${charge.status}.`);
  await notify(event, charge);
}

async function notify(event: string, payment: Charge) {
  const token = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!token) throw new Error('ASAAS_WEBHOOK_TOKEN is empty. Run setup and restart the API.');
  const response = await fetch(`${API}/webhooks/asaas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'asaas-access-token': token },
    body: JSON.stringify({ id: `evt_test_${randomUUID()}`, event, payment }),
  }).catch(() => {
    throw new Error(`The API is not running at ${API}.`);
  });
  if (response.status === 401) throw new Error('The API refused the token. Restart it, so it reads the new .env.');
  if (!response.ok) throw new Error(`The API answered ${response.status}.`);
  console.log(`Notice ${event} delivered to the API.`);
}

/** Ends the sandbox subscription and clears what the test left, the sandbox customer included. */
async function reset(db: pg.Client, row: Row) {
  if (row.asaas_subscription_id) await asaas('DELETE', `/subscriptions/${row.asaas_subscription_id}`, { notFoundOk: true });
  await db.query('BEGIN');
  try {
    await db.query('DELETE FROM payments WHERE subscription_id = $1', [row.id]);
    await db.query(
      `UPDATE subscriptions SET status = 'TRIAL', trial_ends_at = $2, asaas_customer_id = NULL, asaas_subscription_id = NULL,
              billing_method = NULL, charge_on_hold = false, next_charge_at = NULL, overdue_since = NULL, access_until = NULL,
              activation_started_at = NULL, card_brand = NULL, card_last4 = NULL WHERE id = $1`,
      [row.id, freeUntil().toISOString()],
    );
    await db.query('COMMIT');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
}

/** End of the last free day in Brasília, as in src/modules/subscriptions/free-trial.ts. */
function freeUntil(): Date {
  return new Date(new Date(`${BusinessRules.FREE_UNTIL}T00:00:00-03:00`).getTime() + 86_400_000);
}

async function asaas<T>(method: string, path: string, { notFoundOk = false } = {}): Promise<T> {
  const response = await fetch(`${SANDBOX}${path}`, {
    method,
    headers: { access_token: process.env.ASAAS_API_KEY!, 'Content-Type': 'application/json', 'User-Agent': 'lebre-api' },
    signal: AbortSignal.timeout(75_000),
  });
  if (!response.ok && !(notFoundOk && response.status === 404)) {
    const body = (await response.json().catch(() => null)) as { errors?: { description?: string }[] } | null;
    const said = body?.errors?.map((e) => e.description).join(' ') ?? '';
    throw new Error(`Asaas ${method} ${path} answered ${response.status}. ${said}`);
  }
  return (await response.json().catch(() => null)) as T;
}

function show(row: Row) {
  const date = (value: Date | null) => (value ? value.toLocaleDateString('pt-BR') : '-');
  console.log(
    `Subscription: ${row.status}, pays by ${row.billing_method ?? '-'}, next charge ${date(row.next_charge_at)}, access until ${date(row.access_until)}`,
  );
}
