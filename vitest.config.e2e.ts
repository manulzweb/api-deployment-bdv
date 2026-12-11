import { randomBytes } from 'node:crypto';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    env: {
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/postgres',
    },
  },
});
