# Beca de tu Vida — Backend

API de la plataforma Beca de tu Vida: seguimiento de becarios de un programa de becas en varias instituciones de educación superior (IES).

**Tecnologías:** Node.js 22, TypeScript, NestJS 12, Prisma 7, PostgreSQL 16, Redis 7, better-auth, Zod y Vitest.

Accesos rápidos: [índice de documentación](docs/README.md) · [puesta en marcha](#puesta-en-marcha) · [arquitectura](#arquitectura) · [seguridad](docs/audits/security/README.md) · [contribuir](CONTRIBUTING.md) · [reglas para agentes](ai/instructions/AGENTS.md)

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

Monolito modular de NestJS: un módulo por funcionalidad, con capas controller → service → DAO, validación con Zod y mappers de respuesta. PostgreSQL tiene un esquema `public` compartido y un esquema `ies_*` por institución ([ADR-004](docs/architecture/adr/ADR-004-one-schema-per-ies.md)). Redis se usa en dos instancias: una de caché y otra de seguridad (límites de intentos y bloqueos), que además guarda la cola de trabajos. Riesgo, alertas y reportes corren en un proceso aparte (`src/worker.ts`), con BullMQ.

Diagrama: [contenedores y comunicación](docs/architecture/diagrams/tecnico/arquitectura.md#contenedores).

Más detalle: [visión de arquitectura](docs/architecture/overview.md), [el worker](docs/architecture/worker.md), [componentes](docs/architecture/components.md), [decisiones](docs/architecture/architectural-decisions.md) y el [mapa de diagramas](docs/architecture/diagrams/README.md).

## Puesta en marcha

Requisito: Docker con Docker Compose. Node.js 22 solo para correr comandos de `app/` en tu equipo.

```sh
cp .env.example .env
docker compose up --build --watch
```

El Compose de desarrollo es `deploy/compose/docker-compose.dev.yml`; `.env.example` ya lo declara en `COMPOSE_FILE`. Si tu `.env` es anterior, compáralos. Sus valores son públicos: sirven solo en tu máquina.

Al arrancar se aplican las migraciones de `public` y de cada IES, sin crear cuentas ni datos de demostración. Para cargarlos:

```sh
docker compose exec -e SEED_PASSWORD='una-clave-local' api npm run seed:demo
```

| Recurso              | Dirección local                  |
| -------------------- | -------------------------------- |
| API                  | `http://localhost:3000/api/v1`   |
| Swagger              | `http://localhost:3000/api/docs` |
| Estado               | `http://localhost:3000/health`   |
| Correos (Mailpit)    | `http://localhost:8025`          |
| PostgreSQL           | `127.0.0.1:5434`                 |
| Redis caché          | `127.0.0.1:6379`                 |
| Redis seguridad      | `127.0.0.1:6380`                 |
| Depurador API/worker | `127.0.0.1:9229` / `9230`        |

**La [guía de desarrollo](docs/development/setup.md)** explica cómo conectarte y probar cada uno, qué hacer ante los problemas frecuentes y cómo correr la API fuera de Docker. El recorrido de la demostración está en la [guía de demostración](docs/guides/demo-2026.md) y el generador de datos, en [specs/seeders.md](specs/seeders.md).

**Después de un `git pull`:** `docker compose up` reconstruye las imágenes y aplica las migraciones nuevas; con `--watch` activo se hace solo. En Docker se compila con SWC, que no revisa los tipos: usa `npm run typecheck` desde `app/`.

**Producción:** [despliegue paso a paso](docs/guides/despliegue-paso-a-paso.md); el detalle de copias y restauración está en la [guía de `deploy/`](deploy/README.md). Variables y entornos: [infraestructura](docs/operations/README.md).

## Estructura del repositorio

| Ruta                | Contenido                                                                                 |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `app/`              | Proyecto Node completo                                                                    |
| `app/src/modules/`  | Un módulo por funcionalidad: HTTP, reglas, datos y respuesta                              |
| `app/src/common/`   | Piezas transversales (guards, interceptores, puertos, esquemas, enums)                    |
| `app/src/config/`   | Seguridad y configuración: CSRF, límites, Swagger, errores de OpenAPI                     |
| `app/src/database/` | Clientes Prisma (público y por IES), transacciones y traducción de errores                |
| `app/prisma/`       | Esquemas y migraciones (público y por IES)                                                |
| `app/test/`         | Pruebas E2E y de integración, con sus dobles                                              |
| `deploy/`           | Producción: Compose, copias de seguridad y [guía de instalación](deploy/README.md)        |
| `docs/`             | Documentación técnica; [índice](docs/README.md) y [`openapi.json`](docs/api/openapi.json) |
| `specs/`            | Requisitos, planes y tareas por funcionalidad                                             |
| `ai/`               | Reglas para personas y agentes de IA                                                      |
| `.github/`          | CI, plantillas y políticas                                                                |

## Pruebas y calidad

Desde `app/`: `npm test` (unitarias), `npm run test:e2e` y, con Docker, `npm run test:integration`. Antes de un commit deben pasar `typecheck`, `check:structure`, `format:check`, `lint`, `lint:eslint`, `spellcheck`, `knip`, las pruebas y `build`; la lista completa y el porqué están en [`ai/instructions/AGENTS.md`](ai/instructions/AGENTS.md#12-antes-de-hacer-commit). Estrategia y huecos conocidos: [pruebas](docs/testing/README.md).

## Seguridad

La auditoría vigente, con hallazgos, riesgos y plan de remediación, está en [`docs/audits/security/`](docs/audits/security/README.md). Para reportar una vulnerabilidad, sigue la [política de seguridad](SECURITY.md). **Antes de desplegar a producción**, revisa el plan de remediación de la auditoría y la [deuda técnica](docs/audits/technical-debt/technical-debt.md).

## Más documentación

| Área            | Entrada                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Negocio         | [visión general](docs/business/overview.md) y [diseño funcional](docs/diseno-funcional/diseno-funcional-v1.0.md) |
| Reglas          | [reglas de negocio](docs/business/business-rules.md) y [`specs/`](specs/)                                        |
| API             | [openapi.json](docs/api/openapi.json)                                                                            |
| Base de datos   | [docs/database](docs/database/README.md)                                                                         |
| Infraestructura | [docs/operations](docs/operations/README.md)                                                                     |
| Desarrollo      | [setup](docs/development/setup.md), [convenciones](docs/development/conventions.md)                              |
| Decisiones      | [ADR](docs/architecture/adr/) y [changelog](docs/changelog/README.md)                                            |

Cada versión se publica en [Releases](https://github.com/Beca-de-tu-vida/bdv-backend/releases); el proceso está en [CONTRIBUTING.md](CONTRIBUTING.md#publicar-una-versión).
