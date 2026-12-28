# Infraestructura

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

| Documento                                                | Contenido                                             |
| -------------------------------------------------------- | ----------------------------------------------------- |
| [deployment.md](deployment.md)                           | Imágenes Docker, Compose, migraciones, despliegue     |
| [environments.md](environments.md)                       | Entornos y variables de entorno                       |
| [ci-cd.md](ci-cd.md)                                     | GitHub Actions, hooks de Git, herramientas de calidad |
| [observability.md](observability.md)                     | Health, logs, auditoría, procesos en segundo plano    |
| [Contenedores y diagrama](../architecture/containers.md) | Servicios de Compose, volúmenes y redes               |

## Componentes

| Componente              | Tecnología                                                    | Estado                                                                              | Evidencia                                                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API HTTP                | NestJS 12 sobre Express 5, Node 22                            | Implementado                                                                        | [`main.ts`](../../app/src/main.ts#L12)                                                                                                                                     |
| Base de datos           | PostgreSQL 16, esquema `public` más un esquema por IES        | Implementado                                                                        | [`deploy/compose/docker-compose.dev.yml`](../../deploy/compose/docker-compose.dev.yml#L129), [`tenant-prisma.service.ts`](../../app/src/database/tenant-prisma.service.ts) |
| Migrador de IES         | Proceso aparte que ejecuta `watch-tenants.ts`                 | Implementado                                                                        | [`deploy/compose/docker-compose.dev.yml`](../../deploy/compose/docker-compose.dev.yml#L87)                                                                                 |
| Almacén de archivos     | Disco local (`FILE_STORAGE_DIR`), volumen `evidence_data`     | Implementado                                                                        | [`local-file-storage.ts`](../../app/src/modules/storage/local-file-storage.ts)                                                                                             |
| Correo                  | SMTP; sin `SMTP_HOST` fuera de producción no se envía         | Implementado                                                                        | [`mail.module.ts`](../../app/src/modules/mail/mail.module.ts#L40)                                                                                                          |
| Redis                   | Dos contenedores en Compose: `redis-cache` y `redis-security` | Implementado y opcional: caché de lectura y de autenticación, y límites de intentos | [`deploy/compose/docker-compose.dev.yml`](../../deploy/compose/docker-compose.dev.yml#L158), [`package.json`](../../app/package.json#L44)                                  |
| Despliegue a producción | Compose propio, copias y restauración; entrega manual         | Implementado; probado en local                                                      | [`deploy/`](../../deploy/README.md)                                                                                                                                        |

## Arranque de la aplicación

1. `ConfigModule` carga `.env` y `../.env`; el primero gana ([`app.module.ts`](../../app/src/app.module.ts#L36)).
2. `AuthModule.forRoot()` valida `BETTER_AUTH_*` y `DATABASE_URL`; si falta algo, el proceso no arranca ([`auth.config.ts`](../../app/src/modules/auth/config/auth.config.ts#L23)).
3. `main.ts` crea la app con `bodyParser: false`, activa logs JSON en producción y aplica en orden: Helmet, CORS, cookies, CSRF ([`app.setup.ts`](../../app/src/app.setup.ts#L68)); rutas `/api/auth/*` de better-auth y parsers ([`mount-better-auth.ts`](../../app/src/modules/auth/setup/mount-better-auth.ts#L16)); prefijo, versión, validación y cabecera `Location` ([`app.setup.ts`](../../app/src/app.setup.ts#L39)).
4. Fuera de producción publica Swagger en `/api/docs` ([`main.ts`](../../app/src/main.ts#L25)).
5. Escucha en `0.0.0.0:PORT` con `keepAliveTimeout` de 65 s y `headersTimeout` de 66 s; activa los `shutdown hooks`.

## Módulo común

`app/src/common/` no depende de `modules/` (lo comprueba [`check-structure.sh`](../../app/scripts/check-structure.sh#L81)).

| Grupo           | Contenido                                                                                                                                                                                                                           |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ports/`        | `AuditLogger`, `AuditLogWriter`, `EventPublisher`/`EventSubscriber` (bus en proceso), `FileStorage`/`IesFolders`, `RiskEvaluator`, `PromotionRiskEvaluator`, `StudentRiskRefresher`, `TransactionRunner`, `TenantTransactionRunner` |
| `interceptors/` | `AuditInterceptor` (global), `LocationHeaderInterceptor` (global), `ConcurrencyLimitInterceptor` (subidas)                                                                                                                          |
| `schemas/`      | Error `ApiError`, fechas en hora de Colombia, paginación, texto                                                                                                                                                                     |
| `utils/`        | Saneado de auditoría y de errores para logs, escritores XLSX/ZIP, paginación                                                                                                                                                        |
| `enums/`        | Roles, permisos y estados ([`index.ts`](../../app/src/common/enums/index.ts))                                                                                                                                                       |

## Dependencias

Versiones resueltas en `package-lock.json` (archivo generado, no revisado línea a línea): NestJS 12.6.3 (`core`), better-auth 1.7.30, Prisma 7.10.1, Zod 4.6.7, Express 5.3.0, multer 2.5.0, TypeScript 6.0.3, Vitest 4.1.12.

| `override` ([`package.json`](../../app/package.json#L116)) | Versión resuelta                                        |
| ---------------------------------------------------------- | ------------------------------------------------------- |
| `effect: ^3.22.6`                                          | 3.22.6                                                  |
| `glob: 14.0.9`                                             | 14.0.9                                                  |
| `minimatch@>=7: 11.0.19`                                   | 11.0.19 (las ramas 3.x y 5.x quedan fuera del override) |
| `tmp: 0.2.7`                                               | 0.2.7                                                   |
| `undici@6: ^6.29.1`                                        | 6.29.2                                                  |

El repositorio no documenta el motivo de cada override. `allowScripts` autoriza scripts de instalación de `@prisma/engines`, `@scarf/scarf` y `prisma`. `@nestjs/mau` y el script `deploy` (`nest deploy`) no los usa ningún flujo del repositorio; Knip los ignora de forma explícita ([`knip.jsonc`](../../app/knip.jsonc#L19)). `@types/node` es 24 y el runtime es Node 22.
