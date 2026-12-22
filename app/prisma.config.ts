import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// docker compose reads .env at the repository root; an app/.env, if any, wins.
config({ path: ['.env', '../.env'], quiet: true });

/**
 * Prisma 7 settings: schema, migrations and the database used by the CLI.
 * `prisma generate` does not connect, so DATABASE_URL may be missing there.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: { url: process.env['DATABASE_URL'] },
});
