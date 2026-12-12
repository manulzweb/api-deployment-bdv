# Beca de tu Vida — Backend

API de la plataforma Beca de tu Vida: instituciones (IES), periodos académicos, beneficiarios, autenticación y bitácora.

**Tecnologías:** NestJS 12, TypeScript, Prisma 7, PostgreSQL 16, better-auth, Zod y Vitest.

## Requisitos

- Node.js 22
- Docker con Docker Compose

## Correr en local

1. Copia la configuración y completa los valores vacíos de `.env`. `COOKIE_SECRET` y `BETTER_AUTH_SECRET` se generan por separado con `openssl rand -hex 32`.

   ```sh
   cp .env.example .env
   ```

2. Levanta la API, PostgreSQL y Redis:

   ```sh
   docker compose up --build --watch
   ```

3. Define `DATABASE_URL` en `.env` (hay un ejemplo en el archivo) y, en otra terminal, aplica las migraciones:

   ```sh
   npm ci
   npm run db:migrate
   ```

| Recurso            | Dirección                              |
| ------------------ | -------------------------------------- |
| API                | `http://localhost:3002/api/v1`         |
| Estado             | `http://localhost:3002/health`         |
| Swagger            | `http://localhost:3002/api/docs`       |
| Contrato (OpenAPI) | [docs/openapi.json](docs/openapi.json) |

Swagger no se publica con `NODE_ENV=production`.

## Comandos

| Comando                    | Qué hace                                  |
| -------------------------- | ----------------------------------------- |
| `npm run start:dev`        | Inicia la API y recarga con cada cambio   |
| `npm test`                 | Pruebas unitarias                         |
| `npm run test:e2e`         | Pruebas de los flujos HTTP                |
| `npm run test:integration` | Pruebas con PostgreSQL real (pide Docker) |
| `npm run test:cov`         | Pruebas unitarias con cobertura           |
| `npm run db:migrate:dev`   | Crea y aplica una migración               |
| `npm run build`            | Compila a `dist/`                         |

## Versiones

Cada versión se publica en [Releases](https://github.com/Beca-de-tu-vida/bdv-backend/releases) con sus notas. El proceso está en [CONTRIBUTING.md](CONTRIBUTING.md#publicar-una-versión).

## Documentación

- [Cómo contribuir y publicar versiones](CONTRIBUTING.md)
- [Seguridad](SECURITY.md)
- [Diseño funcional](docs/diseno-funcional-v1.0.md)
- [Arquitectura](specs/architecture.md), [API](specs/api.md), [base de datos](specs/database.md) y [estado de los requisitos](specs/requirements.md)
- [Registro de cambios](documentation/changelog/)
