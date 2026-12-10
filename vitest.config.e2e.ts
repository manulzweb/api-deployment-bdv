import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    // mock/ guarda la copia de referencia del módulo de auth: no se prueba.
    exclude: [...configDefaults.exclude, 'mock/**'],
    include: ['**/*.e2e-spec.ts'],
    // AuthModule lee su configuración al importar AppModule. Postgres solo se
    // contacta cuando una ruta usa la BD.
    env: {
      BETTER_AUTH_URL: 'http://localhost:3002',
      BETTER_AUTH_SECRET: 'clave-de-pruebas-e2e-con-mas-de-32-caracteres',
      DATABASE_URL: 'postgres://nodejs:123456@localhost:5434/postgres',
    },
  },
});
