/**
 * Base data every environment needs: the service categories. Idempotent (upsert by slug), so it can
 * be run again after adding a category. Never creates users, professionals or any demo data.
 *
 *   pnpm --filter @lebre/api db:seed      (or `npx prisma db seed` in apps/api)
 *
 * Uses DIRECT_URL from apps/api/.env, the same connection as the migrations. Runs with Node's
 * built-in TypeScript support (Node 22.18+), no extra runner.
 */
import 'dotenv/config';
import pg from 'pg';

/** Name shown in the app and its slug. The app picks each category's icon and color from the slug. */
export const CATEGORIES: ReadonlyArray<readonly [name: string, slug: string]> = [
  ['Elétrica', 'eletrica'],
  ['Pintura', 'pintura'],
  ['Hidráulica', 'hidraulica'],
  ['Alvenaria', 'alvenaria'],
  ['Jardim', 'jardim'],
  ['Montagem', 'montagem'],
  ['Limpeza', 'limpeza'],
  ['Reformas', 'reformas'],
  ['Marido de aluguel', 'marido-de-aluguel'],
  ['Editor de vídeo', 'editor-de-video'],
  ['Reforço escolar', 'reforco-escolar'],
  ['Esteticista', 'esteticista'],
];

const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error('Set DIRECT_URL in apps/api/.env');
const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
const client = new pg.Client({ connectionString: url, ssl: local ? undefined : { rejectUnauthorized: false } });

await client.connect();
try {
  for (const [name, slug] of CATEGORIES) {
    // Keyed by slug: a renamed category keeps its id, and the orders and professionals that point at it.
    await client.query(
      `INSERT INTO categories (id, name, slug) VALUES (gen_random_uuid(), $1, $2)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name`,
      [name, slug],
    );
  }
  const { rows } = await client.query<{ n: number }>('SELECT count(*)::int AS n FROM categories WHERE active');
  console.log(`Categories: ${CATEGORIES.length} upserted, ${rows[0].n} active in the database.`);
} finally {
  await client.end();
}
