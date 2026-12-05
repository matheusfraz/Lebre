import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // Migrations use the direct connection; the app uses DATABASE_URL through the pg adapter.
    url: env('DIRECT_URL'),
  },
});
