# Estrategia de pruebas de Beca de tu Vida

## Pruebas unitarias (`npm test`, `src/**/*.spec.ts`)

Servicios, reglas puras, esquemas Zod, políticas de acceso y saneamiento de la bitácora, con DAO en memoria y puertos de grabación.

## Pruebas e2e (`npm run test:e2e`, `test/*.e2e-spec.ts`)

Flujos HTTP completos con `TestApi` (`test/support/test-api.ts`): better-auth en memoria, login real, JWT real, permisos y alcance.

## Pruebas de integración (`npm run test:integration`)

Contra PostgreSQL en Testcontainers:

- `test/app.integration-spec.ts`: la imagen Docker de producción; migraciones, arranque y respuesta de la API.
- `test/database-schema.integration-spec.ts`: restricciones, triggers, vistas consolidadas e idempotencia del seed.
- `test/tenants.integration-spec.ts`: las migraciones reales de dos IES; aislamiento entre esquemas, reversión de una transacción de IES con su fila de bitácora, `public.beneficiary_index`, IES sin esquema y el manejo de las vistas en `scripts/migrate-tenants.ts` (solo `public.v_*`, solo con migraciones pendientes, sin ocultar el error de la migración).

`test/database-rules.integration-spec.ts` aplica las migraciones y el seed en un PostgreSQL vacío y comprueba con SQL directo que la base de datos rechaza los datos que incumplen el diseño funcional.

## Escenarios obligatorios

- Credenciales incorrectas.
- JWT ausente, falsificado, con `alg: none`, con HS256 o vencido.
- Sesión cerrada con un JWT aún vigente.
- Rol cambiado en la base de datos: aplica en la siguiente petición.
- Rol sin permiso (`403`) y ruta sin declaración (`403`).
- Registro de otra IES (`404`).
- NIT o código de periodo duplicado (`409`).
- Transiciones de estado no permitidas (`409`).
- Edición de un periodo cerrado (`409`).
- Ampliación de plazo sin motivo o con fecha anterior al plazo vigente.
- Motivo obligatorio en acciones auditadas.
- Recuperación de contraseña: correo inexistente, token usado o vencido, contraseña débil.
- Campos desconocidos en el cuerpo (`400`).

## Cobertura

`npm run test:cov` genera la cobertura de las pruebas unitarias. El workflow de SonarQube la ejecuta y la publica en cada push a `develop`.

## Criterio de completitud

Una funcionalidad está completa cuando sus criterios de aceptación están verificados por pruebas y la implementación coincide con su especificación.

`test/seeds.integration-spec.ts` ejecuta los seeds de desarrollo (`prisma/seeds/*.sql` y `prisma/seed.ts`) como lo hace el arranque de Compose, dos veces, sobre un PostgreSQL real.
