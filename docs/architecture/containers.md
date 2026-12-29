# Contenedores (C4 nivel 2)

> Verificado contra `deploy/compose/docker-compose.dev.yml` y `app/Dockerfile` de `develop` el 23/12/2026.

La fuente es [`deploy/compose/docker-compose.dev.yml`](../../deploy/compose/docker-compose.dev.yml), pensado para desarrollo (la API usa la etapa `dev` del Dockerfile). Detalle operativo en [infraestructura](../operations/deployment.md).

| Contenedor              | Tecnología                         | Responsabilidad                                                                                                                                                                                                   | Estado       |
| ----------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `api`                   | Node 22, NestJS 12                 | HTTP y tareas periódicas en un solo proceso. Al arrancar en Compose aplica las migraciones de `public` y de cada IES, concede permisos al rol de la aplicación y pasa a ejecutarse con ese rol, que no tiene DDL. | Implementado |
| `tenant-migrator`       | Node, Prisma CLI                   | Cada `TENANT_WATCH_INTERVAL_SECONDS` (10) crea y migra los esquemas de IES y completa las vistas `public.v_*` cuando hace falta.                                                                                                 | Implementado |
| `db`                    | PostgreSQL 16                      | Esquema `public` (identidad, catálogos, colas, bitácora) y un esquema `ies_*` por IES.                                                                                                                            | Implementado |
| `redis-cache`           | Redis 7, `allkeys-lfu`, 128 MB     | Caché de lectura y del contexto de autenticación. Sin persistencia: si se reinicia, se reconstruye desde PostgreSQL.                                                                                              | Implementado |
| `redis-security`        | Redis 7, `noeviction`, AOF         | Límites de intentos de inicio de sesión y de peticiones. Persiste en el volumen `redisdata`.                                                                                                                      | Implementado |
| Volumen `evidence_data` | Disco local en `/app/storage`      | Archivos de evidencia, una carpeta por IES.                                                                                                                                                                       | Implementado |
| Volumen `report_data`   | Disco local en `/app/report-files` | Archivos de reportes exportados: privados y se borran en cuanto se descargan.                                                                                                                                     | Implementado |

## Diagrama

Diagrama: [contenedores](diagrams/tecnico/arquitectura.md#contenedores).

## Notas

- La API publica su puerto solo en `127.0.0.1`: en producción lo expone un proxy inverso.
- El comentario de [`watch-tenants.ts`](../../app/scripts/watch-tenants.ts) dice que el migrador usa un rol de base propio, pero Compose le da el mismo `POSTGRES_USER` que a la API.
- La imagen de producción (etapa `runtime`) ejecuta `node dist/main` sin migraciones; la etapa `migrate` es un trabajo aparte.
