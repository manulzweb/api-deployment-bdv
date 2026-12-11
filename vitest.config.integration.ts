// vitest.config.integration.ts
// Configure the integration suite and allow time for Docker builds.

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.integration-spec.ts'],
    testTimeout: 300_000,
  },
});
