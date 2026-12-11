# Estrategia de pruebas de Beca de tu Vida

## Pruebas unitarias (`npm test`, `src/**/*.spec.ts`)

Servicios, reglas puras, esquemas Zod, políticas de acceso y saneamiento de la bitácora, con repositorios en memoria y puertos de grabación.

## Pruebas e2e (`npm run test:e2e`, `test/*.e2e-spec.ts`)

Flujos HTTP completos con `TestApi` (`test/support/test-api.ts`): better-auth en memoria, login real, JWT real, permisos y alcance. Los repositorios, las transacciones y la bitácora se sustituyen por versiones en memoria (`test/support/in-memory-persistence.ts`), así que no hace falta base de datos.

## Pruebas de integración (`npm run test:integration`)

- La imagen Docker de producción contra PostgreSQL en Testcontainers: migraciones, arranque y respuesta de la API.
- `test/persistence.integration-spec.ts`: IES y periodos sobre PostgreSQL real, con las migraciones aplicadas. Comprueba la persistencia, la fila de la bitácora, el NIT único sin distinguir mayúsculas, el código de periodo duplicado y el rollback cuando falla la bitácora.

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

`npm run test:cov` publica la cobertura en SonarCloud (solo en `main`).

## Criterio de completitud

Una funcionalidad está completa cuando sus criterios de aceptación están verificados por pruebas y la implementación coincide con su especificación.
