# Contenedores (C4 nivel 2)

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Diagrama: [c4-containers.md](../diagrams/architecture/c4-containers.md). Detalle operativo: [infraestructura](../infrastructure/deployment.md). La fuente es [`docker-compose.yml`](../../docker-compose.yml), pensado para desarrollo (la API usa la etapa `dev`).

| Contenedor              | Tecnología                    | Responsabilidad                                                                                                              | Estado          |
| ----------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `api`                   | Node 22, NestJS 12            | HTTP y tareas periódicas en un solo proceso. Al arrancar en Compose aplica migraciones y, en `development`/`test`, semillas. | Implementado    |
| `tenant-migrator`       | Node, Prisma CLI              | Cada `TENANT_WATCH_INTERVAL_SECONDS` (10) crea y migra los esquemas de IES y reconstruye las vistas `public.v_*`.            | Implementado    |
| `db`                    | PostgreSQL 16                 | Esquema `public` (identidad, catálogos, colas, bitácora) y un esquema `ies_*` por IES.                                       | Implementado    |
| Volumen `evidence_data` | Disco local en `/app/storage` | Archivos de evidencia, una carpeta por IES.                                                                                  | Implementado    |
| `redis`                 | Redis 7                       | Ninguna: `app/src` no lo usa y `package.json` no tiene cliente.                                                              | No implementado |

## Notas

- Compose pasa `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` y `CORS_ORIGINS`; `app/src` no las lee (CORS usa `TRUSTED_ORIGINS`).
- El comentario de [`watch-tenants.ts`](../../app/scripts/watch-tenants.ts) dice que el migrador usa un rol de base propio, pero Compose le da el mismo `POSTGRES_USER` que a la API.
- La imagen de producción (etapa `runtime`) ejecuta `node dist/main` sin migraciones; la etapa `migrate` es un trabajo aparte.
