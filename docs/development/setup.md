# Puesta en marcha

Entorno de desarrollo con `deploy/compose/docker-compose.dev.yml`. Producción es otra cosa: [`deploy/`](../../deploy/README.md).

## Requisitos

Docker con Compose. Node.js 22 solo si vas a correr comandos de `app/` en tu equipo.

## Arrancar

Desde la raíz del repositorio:

```sh
cp .env.example .env              # solo la primera vez
docker compose up --build --watch
```

Si tu `.env` es anterior, compáralo con [`.env.example`](../../.env.example): necesita al menos `COMPOSE_FILE=deploy/compose/docker-compose.dev.yml`.

`--watch` copia los cambios de `app/src` y reconstruye si cambian `app/prisma/` o `package-lock.json`. Las migraciones se aplican solas al arrancar.

| Servicio          | Qué hace                                                 |
| ----------------- | -------------------------------------------------------- |
| `api`             | La API. Compila el código y aplica las migraciones       |
| `worker`          | Riesgo, reportes y alertas. Ejecuta lo que compila `api` |
| `tenant-migrator` | Crea y migra el esquema de cada IES                      |
| `db`              | PostgreSQL                                               |
| `redis-cache`     | Caché                                                    |
| `redis-security`  | Sesiones, bloqueos de login y cola de trabajos           |
| `mailpit`         | Captura los correos                                      |

## Conectarte y probar

Todos los puertos se publican solo en `127.0.0.1`. La variable entre paréntesis cambia el puerto.

### API

- `http://localhost:3000/api/v1` (`APP_PORT`); documentación en `http://localhost:3000/api/docs`.
- Probar: `curl http://localhost:3000/health/ready` responde `"status":"ok"`.

### Datos de demostración

```sh
docker compose exec -e SEED_PASSWORD='una-clave-local' api npm run seed:demo
```

Crea, entre otras, la cuenta `admin@example.com` con esa contraseña. Más detalle en la [guía de demostración](../guides/demo-2026.md).

### PostgreSQL

| Dato            | Valor                                |
| --------------- | ------------------------------------ |
| Host y puerto   | `127.0.0.1:5434` (`POSTGRES_PORT`)   |
| Base            | `POSTGRES_DB`                        |
| Usuario y clave | `POSTGRES_USER`, `POSTGRES_PASSWORD` |

Probar sin instalar nada:

```sh
docker compose exec db psql -U bdv -d bdv -c 'select name, schema_name from ies'
```

### Redis

| Instancia        | Puerto                         | Usuario | Contraseña       |
| ---------------- | ------------------------------ | ------- | ---------------- |
| `redis-cache`    | `6379` (`REDIS_CACHE_PORT`)    | `bdv`   | `REDIS_PASSWORD` |
| `redis-security` | `6380` (`REDIS_SECURITY_PORT`) | `bdv`   | `REDIS_PASSWORD` |

```sh
docker compose exec redis-cache redis-cli --user bdv ping          # PONG
docker compose exec redis-security redis-cli --user bdv --scan --pattern 'bdv:*'
```

El usuario `bdv` solo ve las claves `bdv:*` y no puede usar `KEYS`, `INFO` ni `FLUSHALL`. No borres claves de `redis-security`.

### Correos (Mailpit)

- Bandeja: `http://localhost:8025` (`MAILPIT_UI_PORT`).
- `.env`: `SMTP_HOST=mailpit`, `SMTP_PORT=1025`, sin usuario ni contraseña.
- Probar: pide la recuperación de contraseña de una cuenta que exista, o crea el primer administrador (solo funciona si no hay otro activo):

```sh
docker compose exec api sh -c 'DATABASE_URL="postgresql://$DB_APP_USER:$DB_APP_PASSWORD@db:$POSTGRES_PORT/$POSTGRES_DB" node dist/create-admin.js --email yo@example.com --name "Mi Nombre"'
```

La aplicación solo envía sin TLS a `mailpit`, `localhost` o `127.0.0.1`, y nunca en producción.

### Depurador

1. Con el proyecto arriba, abre en VS Code la carpeta raíz.
2. En «Ejecutar y depurar» elige **API (Docker)** (puerto `9229`, `DEBUG_PORT`) o **Worker (Docker)** (`9230`, `WORKER_DEBUG_PORT`).
3. Pon un punto de parada en `app/src` y llama a la ruta.

Probar que el puerto responde: `curl http://127.0.0.1:9229/json/list`.

## Problemas frecuentes

| Síntoma                                    | Solución                                                                   |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| `no configuration file provided`           | Falta `COMPOSE_FILE` en `.env`                                             |
| Faltan migraciones después de un `pull`    | `docker compose up --build`                                                |
| `JavaScript heap out of memory`            | Sube `NODE_HEAP_MB` y `APP_MEM_LIMIT`                                      |
| `port is already allocated`                | Cambia la variable del puerto en `.env`                                    |
| Errores de tipos que no aparecen en Docker | Docker compila con SWC, que no revisa tipos: `npm run typecheck` en `app/` |

`docker compose down` detiene y conserva los datos. **`docker compose down -v` los borra.**

## API fuera de Docker

1. `docker compose up -d db`.
2. En `.env` define `DATABASE_URL=postgresql://bdv:<contraseña>@localhost:5434/bdv`.
3. Desde `app/`:

```sh
npm ci                     # genera los clientes de Prisma
npm run db:migrate         # esquema public
npm run db:migrate:tenants # esquemas de IES
npm run start:dev
npm run start:worker       # en otra terminal
```

## Comandos de `app/`

| Comando                                       | Uso                                                   |
| --------------------------------------------- | ----------------------------------------------------- |
| `npm test`                                    | Unitarias                                             |
| `npm run test:e2e`                            | HTTP, sin base de datos                               |
| `npm run test:integration`                    | Testcontainers (requiere Docker)                      |
| `npm run typecheck`                           | Revisión de tipos                                     |
| `npm run build`                               | Compila a `dist/`                                     |
| `npm run openapi:generate` y `openapi:lint`   | Contrato de la API (después de `build`)               |
| `npm run db:migrate:dev`                      | Nueva migración de `public`                           |
| `sh scripts/new-tenant-migration.sh <nombre>` | Nueva migración de IES; revisa el SQL antes de usarlo |

`openapi:generate` necesita `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` y `DATABASE_URL`.
