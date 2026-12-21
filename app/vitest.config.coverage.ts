import { defineConfig } from 'vitest/config';
import unit from './vitest.config.js';
import http from './vitest.config.e2e.js';

// Count both layers in one LCOV report, including code reached only over HTTP.
export default defineConfig({
  ...unit,
  test: {
    ...unit.test,
    env: http.test?.env,
    include: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
    coverage: {
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/generated/**'],
    },
  },
});
