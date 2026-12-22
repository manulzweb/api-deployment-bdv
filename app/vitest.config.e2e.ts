import { randomBytes } from 'node:crypto';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    // mock/ guarda la copia de referencia del módulo de auth: no se prueba.
    exclude: [...configDefaults.exclude, 'mock/**', '.claude/**'],
    include: ['**/*.e2e-spec.ts'],
    // AuthModule lee su configuración al importar AppModule. Postgres solo se
    // contacta cuando una ruta usa la BD.
    env: {
      BETTER_AUTH_URL: 'http://localhost:3000',
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      DATABASE_URL: 'postgres://nodejs:123456@localhost:5434/postgres',
    },
  },
});
