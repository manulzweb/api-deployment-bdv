# Despliegue

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

Estado: el despliegue local con Compose está **Implementado**; el de producción está **Parcialmente implementado** (hay imágenes, no hay orquestación ni flujo de entrega).

## Imágenes ([`app/Dockerfile`](../../app/Dockerfile))

| Etapa             | Base             | Uso         | Notas                                                                                          |
| ----------------- | ---------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| `base`            | `node:22-alpine` | Común       | Fijada por digest; `apk upgrade`                                                               |
| `deps`            | `base`           | Instalación | `npm ci --ignore-scripts`, con la caché de npm en un montaje de caché de BuildKit              |
| `dev`             | `deps`           | Compose     | `npm run start:dev`, usuario root                                                              |
| `build`           | `deps`           | Compilación | `npm run build` (`prebuild` genera Prisma)                                                     |
| `migrate`         | `deps`           | Migraciones | Usuario `node`; `prisma migrate deploy && node scripts/migrate-tenants.ts`                     |
| `runtime` (final) | `base`           | Producción  | Solo dependencias de ejecución, sin npm ni yarn, usuario `node`, puerto 3000, `node dist/main` |

La imagen `base` se fija por digest para que cada construcción parta de los mismos bytes. Para tomar un parche nuevo de Node 22 hay que resolver el digest actual de `node:22-alpine` (`docker buildx imagetools inspect node:22-alpine`) y cambiarlo en el `Dockerfile`; el repositorio no tiene Dependabot ni Renovate que lo haga solo.

La etapa `runtime` borra de `node_modules` la cadena del CLI de Prisma (`prisma`, su studio y servidor de desarrollo, `effect`, `pglite`) y `vite` con `rolldown` y `lightningcss`. npm los conserva con `--omit=dev` porque `prisma` y `vite` son `devDependencies` que una dependencia de producción lista como pares opcionales; la API compilada no los carga. La imagen conserva `@prisma/client`, `@prisma/adapter-pg` y el binario nativo de `@css-inline`, que usa el correo, por lo que no se puede usar `--omit=optional`. Medido en una construcción en frío: la imagen pasó de 940 MB a 588 MB y `node_modules`, de 522 MB a 264 MB.

La etapa `runtime` define un `HEALTHCHECK` de vida sobre `GET /health`, que no consulta PostgreSQL ni Redis, de modo que una caída de la base no reinicia una API sana. La comprobación usa `node`, porque la imagen no trae `curl` ni `wget` de forma garantizada. No es una comprobación de disponibilidad: para eso está `GET /health/ready`.

[`.dockerignore`](../../app/.dockerignore) excluye `.env*`, pruebas, configuración de herramientas y las carpetas de archivos locales (`storage/`, `report-files/`).

## Compose ([`docker-compose.yml`](../../docker-compose.yml))

| Servicio          | Imagen o etapa             | Puertos                            | Volumen                      | Salud                              | Límites                          |
| ----------------- | -------------------------- | ---------------------------------- | ---------------------------- | ---------------------------------- | -------------------------------- |
| `api`             | `dev`                      | `APP_PORT` en todas las interfaces | `evidence_data:/app/storage` | ninguna                            | `APP_CPU_LIMIT`, `APP_MEM_LIMIT` |
| `tenant-migrator` | `migrate` con otro comando | ninguno                            | ninguno                      | ninguna, `restart: unless-stopped` | 0.5 CPU, 256M                    |
| `db`              | `postgres:16-alpine`       | `127.0.0.1`                        | `pgdata`                     | `pg_isready`                       | `DB_CPU_LIMIT`, `DB_MEM_LIMIT`   |
| `redis`           | `redis:7-alpine`           | `127.0.0.1`                        | `redisdata`                  | `PING`                             | ninguno                          |

Este archivo es de desarrollo: usa la etapa `dev`, `NODE_ENV=development` por defecto y los valores públicos de `.env.example`. No debe usarse tal cual en producción.

### Arranque del contenedor `api`

1. Construye `DATABASE_URL` con las variables `POSTGRES_*`.
2. `npm run db:migrate` (esquema `public`).
3. En `development`/`test`: con `SEED_PASSWORD` de 8 o más caracteres ejecuta `node prisma/seed.ts`; si no, carga los SQL de demostración sin usuarios y migra las IES. En otros entornos solo ejecuta `migrate-tenants.ts`.
4. `npm run start:dev`.

### Migrador de IES

La API guarda `schema_name` al crear una IES y no ejecuta DDL (ADR-004). [`watch-tenants.ts`](../../app/scripts/watch-tenants.ts) lanza [`migrate-tenants.ts`](../../app/scripts/migrate-tenants.ts) cada `TENANT_WATCH_INTERVAL_SECONDS` (10 s). Mientras el esquema no esté migrado, `TenantPrismaService` lanza `IesSchemaNotFoundError`. Cuando hay migraciones pendientes, el script elimina las vistas `public.v_*` que leen tablas de IES y las reconstruye al final, también si una IES falla. Una pasada fallida se registra y se reintenta; `SIGTERM` espera a que termine la pasada.

El comentario del script dice que el trabajo usa su propio rol de base de datos; Compose le entrega el mismo `POSTGRES_USER` que a la API.

## Producción: lo que el código permite

El repositorio no define este procedimiento; se deduce del Dockerfile:

1. Construir `docker build --target migrate app` y ejecutarlo con `DATABASE_URL`.
2. Construir `docker build app` (etapa `runtime`) y ejecutarlo con las variables de [environments.md](environments.md) y `NODE_ENV=production` (ya fijado en la imagen).
3. Montar un volumen persistente en `/app/storage`; con varias instancias debe ser compartido.
4. Ejecutar `node scripts/watch-tenants.ts` con la imagen `migrate` para las IES creadas después.
5. Poner un proxy TLS delante y fijar `TRUST_PROXY_HOPS` al número de saltos.

### Primer administrador

Con las migraciones aplicadas y la API en marcha, dentro del contenedor de la API:

```sh
docker exec <contenedor-api> node dist/create-admin.js --email admin@example.com --name "Nombre Apellido"
```

- Crea una cuenta `ADMIN` sin contraseña y envía por correo el enlace para elegirla; necesita `SMTP_*` y `FRONTEND_URL`. El enlace nunca se muestra en la consola.
- Si el correo falla, termina con código 1. Se corrige el SMTP y se repite con el mismo correo: envía otro enlace a la misma cuenta.
- Se niega si ya hay otro administrador activo: los demás se crean desde la aplicación.
- Queda en la bitácora con el autor `system`.

Limitaciones:

- Los trabajadores de riesgo, reportes y alertas y el límite de peticiones viven en la memoria de cada instancia ([observability.md](observability.md)).
- La política de riesgo se administra con `node dist/risk-policy.js show|apply` ([`risk-policy.ts`](../../app/src/risk-policy.ts)).
- No hay procedimiento de copias de seguridad ni de reversión de migraciones en la configuración revisada. Para los archivos, ver la [guía de almacenamiento](../guides/almacenamiento-archivos.md).

## Versiones

Una etiqueta `vX.Y.Z[-sufijo]` sobre un commit de `main` crea un Release de GitHub con notas generadas ([`release.yml`](../../.github/workflows/release.yml)). No publica imágenes ni despliega.
