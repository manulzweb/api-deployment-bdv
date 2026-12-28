# Beca de tu Vida — Backend

API de la plataforma Beca de tu Vida: seguimiento de becarios de un programa de becas en varias instituciones de educación superior (IES).

**Tecnologías:** Node.js 22, TypeScript, NestJS 12, Prisma 7, PostgreSQL 16, Redis 7, better-auth, Zod y Vitest.

Accesos rápidos: [índice de documentación](docs/README.md) · [puesta en marcha](#puesta-en-marcha) · [arquitectura](#arquitectura) · [seguridad](docs/security-audit/README.md) · [contribuir](.github/CONTRIBUTING.md) · [reglas para agentes](ai/AGENTS.md)

## Qué hace

Da a la Secretaría de Educación y a las IES una fuente común sobre cada becario: en qué programa está, cómo va académicamente, si promueve de semestre, qué reporta sobre su bienestar y cómo avanza su condonación. Las IES usan modelos de calificación y calendarios distintos; la API los normaliza, controla plazos y cierres, deja rastro de los cambios y alerta sobre situaciones de riesgo.

Este repositorio es solo el backend (API REST). La interfaz web vive en otro repositorio. Lo que pide el [diseño funcional](docs/diseno-funcional/diseno-funcional-v1.0.md) y el código aún no tiene está en la [visión de negocio](docs/business/overview.md).

| Actor                          | Rol            | Alcance            |
| ------------------------------ | -------------- | ------------------ |
| Administrador de la Secretaría | `ADMIN`        | Global             |
| Supervisor de la Secretaría    | `SUPERVISOR`   | Global             |
| Operador de IES                | `IES_OPERATOR` | Su IES             |
| Becario                        | `STUDENT`      | Su propio registro |

El becario tiene uno de estos estados: `ACTIVE`, `SUSPENDED`, `WITHDRAWN` o `GRADUATED`, con la causa que lo explica (`cause`). Detalle en [actores](docs/business/actors.md), [reglas de negocio](docs/business/business-rules.md) y [glosario](docs/business/glossary.md).

## Arquitectura

Monolito modular de NestJS: un módulo por funcionalidad, con capas controller → service → DAO, validación con Zod y mappers de respuesta. PostgreSQL tiene un esquema `public` compartido y un esquema `ies_*` por institución ([ADR-004](docs/adr/ADR-004-one-schema-per-ies.md)). Redis se usa en dos instancias: una de caché y otra de seguridad (límites de intentos y bloqueos), que además guarda la cola de trabajos. Riesgo, alertas y reportes corren en un proceso aparte (`src/worker.ts`), con BullMQ.

Diagrama: [contenedores y comunicación](docs/diagrams/tecnico/arquitectura.md#contenedores).

Más detalle: [visión de arquitectura](docs/architecture/overview.md), [el worker](docs/architecture/worker.md), [componentes](docs/architecture/components.md), [decisiones](docs/architecture/architectural-decisions.md) y el [mapa de diagramas](docs/diagrams/README.md).

## Puesta en marcha

Requisitos: Node.js 22 y Docker con Docker Compose.

```sh
cp .env.example .env
docker compose up --build --watch
```

Los valores de `.env.example` son públicos: sirven solo en tu máquina. En un despliegue genera los tuyos; `BETTER_AUTH_SECRET` y `COOKIE_SECRET` necesitan 32 caracteres o más. Al arrancar se aplican las migraciones de `public` y de cada IES, sin crear cuentas ni datos de demostración.

**Después de un `git pull`:** `docker compose up` reconstruye las imágenes, así que aplica las migraciones nuevas. Con `--watch` activo, un cambio en `app/prisma/` reconstruye y reinicia los servicios solo. En Docker el código se compila con SWC, que no revisa los tipos: para eso usa `npm run typecheck` desde `app/`. Sin Docker para la API, repite `npm ci`, `npm run db:migrate` y `npm run db:migrate:tenants`.

**Conectarte desde tu equipo** (solo desde `127.0.0.1`; las claves están en tu `.env`):

| Servicio              | Puerto                                    | Usuario         |
| --------------------- | ----------------------------------------- | --------------- |
| PostgreSQL            | `5434` (`POSTGRES_PORT`)                  | `POSTGRES_USER` |
| Redis de caché        | `6379` (`REDIS_CACHE_PORT`)               | `bdv`           |
| Redis de seguridad    | `6380` (`REDIS_SECURITY_PORT`)            | `bdv`           |
| Correos (Mailpit)     | http://localhost:8025 (`MAILPIT_UI_PORT`) | —               |
| Depurador de la API   | `9229` (`DEBUG_PORT`)                     | —               |
| Depurador de `worker` | `9230` (`WORKER_DEBUG_PORT`)              | —               |

Para depurar desde VS Code usa las configuraciones de `.vscode/launch.json`. Para que los correos lleguen a Mailpit, tu `.env` debe tener `SMTP_HOST=mailpit` y `SMTP_PORT=1025`, sin usuario ni contraseña.

El Compose de desarrollo es `docker-compose.dev.yml`. Si tu `.env` es anterior, añade `COMPOSE_FILE=docker-compose.dev.yml`. El usuario `bdv` de Redis solo ve las claves `bdv:*`.

**Sin Docker para la API** (desde `app/`, con `DATABASE_URL` en `.env`):

```sh
docker compose up -d db
npm ci
npm run db:migrate
npm run db:migrate:tenants
npm run start:dev
```

| Recurso                    | Dirección local                  |
| -------------------------- | -------------------------------- |
| API                        | `http://localhost:3000/api/v1`   |
| Estado                     | `http://localhost:3000/health`   |
| Swagger (no en producción) | `http://localhost:3000/api/docs` |

Para cargar datos de demostración usa `npm run seed:demo` (pide `SEED_PASSWORD`); el recorrido está en la [guía de demostración](docs/guides/demo-2026.md) y la configuración del generador en [specs/seeders.md](specs/seeders.md).

**Producción:** instalación, copias y actualización en la [guía de `deploy/`](deploy/README.md). Variables y entornos: [infraestructura](docs/infrastructure/README.md).

## Estructura del repositorio

| Ruta                | Contenido                                                                             |
| ------------------- | ------------------------------------------------------------------------------------- |
| `app/`              | Proyecto Node completo                                                                |
| `app/src/modules/`  | Un módulo por funcionalidad: HTTP, reglas, datos y respuesta                          |
| `app/src/common/`   | Piezas transversales (guards, interceptores, puertos, esquemas, enums)                |
| `app/src/config/`   | Seguridad y configuración: CSRF, límites, Swagger, errores de OpenAPI                 |
| `app/src/database/` | Clientes Prisma (público y por IES), transacciones y traducción de errores            |
| `app/prisma/`       | Esquemas y migraciones (público y por IES)                                            |
| `app/test/`         | Pruebas E2E y de integración, con sus dobles                                          |
| `deploy/`           | Producción: Compose, copias de seguridad y [guía de instalación](deploy/README.md)    |
| `docs/`             | Documentación técnica; [índice](docs/README.md) y [`openapi.json`](docs/openapi.json) |
| `specs/`            | Requisitos, planes y tareas por funcionalidad                                         |
| `ai/`               | Reglas para personas y agentes de IA                                                  |
| `.github/`          | CI, plantillas y políticas                                                            |

## Pruebas y calidad

Desde `app/`: `npm test` (unitarias), `npm run test:e2e` y, con Docker, `npm run test:integration`. Antes de un commit deben pasar `typecheck`, `check:structure`, `format:check`, `lint`, `lint:eslint`, `spellcheck`, `knip`, las pruebas y `build`; la lista completa y el porqué están en [`ai/AGENTS.md`](ai/AGENTS.md#12-antes-de-hacer-commit). Estrategia y huecos conocidos: [pruebas](docs/testing/README.md).

## Seguridad

La auditoría vigente, con hallazgos, riesgos y plan de remediación, está en [`docs/security-audit/`](docs/security-audit/README.md). Para reportar una vulnerabilidad, sigue la [política de seguridad](.github/SECURITY.md). **Antes de desplegar a producción**, revisa el plan de remediación de la auditoría y la [deuda técnica](docs/audit/technical-debt.md).

## Más documentación

| Área            | Entrada                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Negocio         | [visión general](docs/business/overview.md) y [diseño funcional](docs/diseno-funcional/diseno-funcional-v1.0.md) |
| Funcionalidades | [docs/features](docs/features/README.md)                                                                         |
| API             | [docs/api](docs/api/README.md) y [openapi.json](docs/openapi.json)                                               |
| Base de datos   | [docs/database](docs/database/README.md)                                                                         |
| Infraestructura | [docs/infrastructure](docs/infrastructure/README.md)                                                             |
| Desarrollo      | [setup](docs/development/setup.md), [convenciones](docs/development/conventions.md)                              |
| Decisiones      | [ADR](docs/adr/) y [changelog](docs/changelog/README.md)                                                         |

Cada versión se publica en [Releases](https://github.com/Beca-de-tu-vida/bdv-backend/releases); el proceso está en [CONTRIBUTING.md](.github/CONTRIBUTING.md#publicar-una-versión).
