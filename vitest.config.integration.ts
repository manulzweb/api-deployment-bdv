// vitest.config.integration.ts

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.integration-spec.ts'],
    testTimeout: 300_000,
  },
});
