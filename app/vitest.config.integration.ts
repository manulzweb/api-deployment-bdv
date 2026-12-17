// vitest.config.integration.ts

import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, '.claude/**'],
    include: ['test/**/*.integration-spec.ts'],
    testTimeout: 300_000,
    // Starting a container takes longer than the default 10 seconds.
    hookTimeout: 300_000,
  },
});
