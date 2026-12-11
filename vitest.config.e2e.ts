// vitest.config.e2e.ts

import { randomBytes } from 'node:crypto';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // mock/ guarda la copia de referencia del módulo de auth: no se prueba.
    exclude: [...configDefaults.exclude, 'mock/**'],
    // AuthModule (HU-23) lee su configuración al importar AppModule. Postgres
    // solo se contacta cuando una ruta usa la BD.
    env: {
      BETTER_AUTH_URL: 'http://localhost:3002',
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/postgres',
    },
  },
});
