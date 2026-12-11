// vitest.config.integration.ts

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.integration-spec.ts'],
    testTimeout: 300_000,
    // Starting PostgreSQL and applying the migrations happens in beforeAll.
    hookTimeout: 300_000,
  },
});
