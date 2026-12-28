# Estrategia de pruebas

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

| Nivel       | Comando                    | Configuración                                                                   | Dependencias                                                                                                   |
| ----------- | -------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Unitarias   | `npm test`                 | [`vitest.config.ts`](../../app/vitest.config.ts)                                | DAO en memoria y dobles                                                                                        |
| E2E         | `npm run test:e2e`         | [`vitest.config.e2e.ts`](../../app/vitest.config.e2e.ts)                        | [`TestApi`](../../app/test/helpers/test-api.ts): módulos concretos, better-auth en memoria, login y JWT reales |
| Integración | `npm run test:integration` | [`vitest.config.integration.ts`](../../app/vitest.config.integration.ts), 300 s | Testcontainers, PostgreSQL 16, Docker                                                                          |
| Cobertura   | `npm run test:cov`         | [`vitest.config.coverage.ts`](../../app/vitest.config.coverage.ts)              | Unitarias y e2e, LCOV; sin umbrales                                                                            |

## Qué no cubre cada nivel

- `TestApi` no carga `AppModule` ni aplica `configureSecurity`: CSRF, CORS y Helmet se prueban aparte ([`csrf.e2e-spec.ts`](../../app/test/e2e/identity/csrf.e2e-spec.ts), [`app.e2e-spec.ts`](../../app/test/e2e/infrastructure/app.e2e-spec.ts)). El `AuditInterceptor` global se registra en `AppModule`.
- `TestApi` sustituye varios DAO y la bitácora por versiones en memoria: la persistencia solo se verifica en integración.
- [`app.integration-spec.ts`](../../app/test/integration/infrastructure/app.integration-spec.ts) construye la imagen de producción, pero no migra la base: comprueba `401` en `/api/v1/auth/me` y `404` en `/api/docs`.
- [`health.e2e-spec.ts`](../../app/test/e2e/infrastructure/health.e2e-spec.ts) comprueba la respuesta pública de `/health`.

## Datos

- [`fixtures/self-reports.ts`](../../app/test/fixtures/self-reports.ts) es un banco sintético; sus puntuaciones no son las oficiales.
- `test/support/database-fixture.ts` solo corre con `NODE_ENV=test`.
- La configuración e2e genera un secreto aleatorio y declara una `DATABASE_URL` local fija que solo se usa si una ruta toca la base.

## En CI

El trabajo `tests` ejecuta cobertura, integración y e2e ([ci-cd.md](../operations/ci-cd.md)).

## Recomendaciones

Fijar umbrales de cobertura, activar el Quality Gate de Sonar, evitar la doble ejecución de e2e y añadir una prueba de arranque completo (imagen `migrate` más `runtime`).
