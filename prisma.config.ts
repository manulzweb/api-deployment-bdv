import 'dotenv/config';
import { defineConfig } from 'prisma/config';

/**
 * Prisma 7 settings: schema, migrations and the database used by the CLI.
 * `prisma generate` does not connect, so DATABASE_URL may be missing there.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    // Test data only (never in production): SEED_PASSWORD=... npx prisma db seed
    seed: 'node prisma/seed.ts',
  },
  datasource: { url: process.env['DATABASE_URL'] },
});
