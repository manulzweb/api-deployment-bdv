# Dependencias

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Internas

La tabla completa, generada desde el código, está en [module-dependencies.md](module-dependencies.md). El mapa por grupos está en los [diagramas de arquitectura](diagrams/tecnico/arquitectura.md#módulos).

- **Módulos más usados:** `academic-periods` (7 módulos), después `ies` y `risk` (5) y `mail` (4).
- **Módulo con más dependencias:** `promotions` (periodos, fichas, beneficiarios, modelos, riesgo y autorreportes).
- **Sin dependencias de otros módulos de negocio:** `alert-actions`, `dashboard`, `health`, `programs`, `risk`, `audit`, `mail` y `storage` (`auth` se trata como transversal).
- **`common` no importa de `modules/`:** confirmado; también lo comprueba `check:structure`.
- **`common` ↔ `database`:** `database` implementa puertos de `common`, y [`audit.interceptor.ts`](../../app/src/common/interceptors/audit.interceptor.ts) importa `PrismaService`.
- **Sin ciclos entre módulos de negocio:** `ies` pregunta si hay un modelo vigente con el puerto [`GradingModelAvailability`](../../app/src/common/ports/grading-model-availability.ts) de `common`, que implementa `grading-models`. `GradingModelsModule` es `@Global` para que `IesModule` lo reciba sin importarlo. Lo comprueba [`module-boundaries.spec.ts`](../../app/test/architecture/module-boundaries.spec.ts).
- **Imports sin pasar por el módulo de Nest:** `grading-models` usa un esquema de `risk`, y `notifications` usa reglas puras de `risk` y `self-reports`.
- **Proveedor repetido:** `beneficiaries`, `condonation-plans` y `evidences` vuelven a registrar `TenantTransactionRunner`, que ya exporta el `PrismaModule` global.

### Acoplamiento por datos

El grafo de imports no muestra que varios DAO consultan directamente tablas o vistas de otros dominios. Por ejemplo, los de `promotions`, `risk`, `condonation-plans` y `notifications` leen `beneficiaries`; los de `dashboard` y `reports` leen las vistas `public.v_*`; y el de `risk` lee entrevistas, autorreportes, planes y promociones.

## Externas (producción)

Fuente: [`package.json`](../../app/package.json).

| Paquete                                         | Uso                                                                                         |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `@nestjs/common, core, platform-express`        | Framework HTTP sobre Express; la subida de archivos usa multer a través de platform-express |
| `express`                                       | Parsers, rutas de better-auth y tipos                                                       |
| `@nestjs/config`                                | Configuración y `.env`                                                                      |
| `@nestjs/authentication, @nestjs/authorization` | Guards globales, JWT/JWKS y políticas                                                       |
| `@nestjs/throttler`                             | Rate limiting, con contadores en `redis-security` si hay conexión y en memoria si no        |
| `redis`                                         | Cliente `node-redis` para la caché y los límites de intentos                                |
| `@nestjs/swagger`                               | OpenAPI y Swagger UI                                                                        |
| `@nestjs-modules/mailer`                        | Envío SMTP                                                                                  |
| `better-auth`                                   | Cuentas, sesiones, JWT, recuperación                                                        |
| `@prisma/adapter-pg, @prisma/client`            | ORM; `@prisma/client` es la base de los clientes generados en `src/generated`               |
| `pg`                                            | Pools de conexión                                                                           |
| `zod`                                           | Validación y tipos                                                                          |
| `helmet, cookie-parser, csrf-csrf`              | Cabeceras, cookies y CSRF                                                                   |
| `fflate`                                        | Compresión ZIP de los libros XLSX                                                           |
| `rxjs, reflect-metadata`                        | Requisitos de NestJS                                                                        |
| `@fastify/static`                               | Sin `import` en `app/src`; la API usa Express. Conviene confirmar si sigue siendo necesario |

## Herramientas de desarrollo

Nest CLI, TypeScript, Prisma CLI, Vitest, Supertest, Testcontainers, oxlint, ESLint, Prettier, knip, cspell, Spectral, husky, lint-staged y commitlint. Se describen en [desarrollo](../development/contributing.md) y [pruebas](../testing/README.md).

## Servicios en ejecución

PostgreSQL 16, un servidor SMTP y Redis, en dos instancias: `redis-cache` (caché de lectura y de contexto) y `redis-security` (límites e intentos). Redis es opcional: si faltan `REDIS_CACHE_URL` y `REDIS_SECURITY_URL`, la API arranca sin él y usa respaldos en memoria y PostgreSQL. Detalle en estado de Redis.
