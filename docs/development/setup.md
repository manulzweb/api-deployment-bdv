# Puesta en marcha

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Requisitos

Node.js 22 (con ejecución nativa de TypeScript para `scripts/*.ts`; el repositorio no fija la versión con `engines` ni `.nvmrc`) y Docker con Compose.

## Con Docker Compose

```sh
cp .env.example .env
docker compose up --build --watch
```

Sincroniza `app/src` y reconstruye si cambia `package-lock.json`. Para borrar los datos: `docker compose down -v`.

| Recurso | Dirección                        |
| ------- | -------------------------------- |
| API     | `http://localhost:3000/api/v1`   |
| Health  | `http://localhost:3000/health`   |
| Swagger | `http://localhost:3000/api/docs` |

## API fuera de Docker

1. `docker compose up -d db`.
2. En `.env` define `DATABASE_URL=postgresql://<usuario>:<contraseña>@localhost:5434/<base>` (puerto `POSTGRES_PORT`).
3. Desde `app/`:

```sh
npm ci                     # postinstall genera los clientes de Prisma
npm run db:migrate         # esquema public
npm run db:migrate:tenants # esquemas de IES
npm run seed               # opcional; NODE_ENV=development y SEED_PASSWORD
npm run start:dev
```

## Comandos

| Comando (en `app/`)                           | Uso                                                                                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `npm test`                                    | Unitarias                                                                                                  |
| `npm run test:e2e`                            | HTTP, sin base de datos                                                                                    |
| `npm run test:integration`                    | Testcontainers (requiere Docker)                                                                           |
| `npm run test:cov`                            | Unitarias y e2e con cobertura                                                                              |
| `npm run build`                               | Compila a `dist/`                                                                                          |
| `npm run openapi:generate` / `openapi:lint`   | Contrato (tras `build`)                                                                                    |
| `npm run db:migrate:dev`                      | Nueva migración de `public`                                                                                |
| `sh scripts/new-tenant-migration.sh <nombre>` | Nueva migración de IES, a partir de la diferencia con el `schema.prisma` del último commit; revisar el SQL |

`openapi:generate` necesita `BETTER_AUTH_SECRET`, `DATABASE_URL` y, según el flujo de CI, `BETTER_AUTH_URL`.
