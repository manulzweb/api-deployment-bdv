# Beca de tu Vida — Backend

API de la plataforma Beca de tu Vida: seguimiento de becarios de un programa de becas en varias instituciones de educación superior (IES).

**Tecnologías:** Node.js 22, TypeScript, NestJS 12, Prisma 7, PostgreSQL 16, Redis 7, better-auth, Zod y Vitest.

Accesos rápidos: [índice de documentación](docs/README.md) · [puesta en marcha](#puesta-en-marcha) · [despliegue](#despliegue) · [arquitectura](#arquitectura) · [seguridad](docs/audits/security/README.md) · [contribuir](CONTRIBUTING.md) · [reglas para agentes](ai/instructions/AGENTS.md)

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

**Staging y producción:** ver [despliegue](#despliegue). Variables y entornos: [infraestructura](docs/operations/README.md).

## Despliegue

Todo corre con Docker Compose. PostgreSQL **no** viene incluido: se usa uno propio (16 o posterior), por URL. El frontend está en [otro repositorio](https://github.com/Beca-de-tu-vida/bdv-frontend) y se despliega aparte.

| Entorno    | Compose                                                                                   | Para qué                                          |
| ---------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Producción | [`docker-compose.prod.yml`](deploy/compose/docker-compose.prod.yml)                       | Servidor propio, con proxy HTTPS delante          |
| Staging    | [`docker-compose.dokploy-staging.yml`](deploy/compose/docker-compose.dokploy-staging.yml) | Pruebas en Dokploy. **No** es para producción     |
| Desarrollo | [`docker-compose.dev.yml`](deploy/compose/docker-compose.dev.yml)                         | Tu equipo ([puesta en marcha](#puesta-en-marcha)) |

Detalle de proxy, copias, restauración y operación: [guía de `deploy/`](deploy/README.md). Versión para el equipo de infraestructura: [despliegue paso a paso](docs/guides/despliegue-paso-a-paso.md).

### Qué se levanta

| Servicio          | Qué hace                                                                  | Memoria máxima |
| ----------------- | ------------------------------------------------------------------------- | -------------- |
| `api`             | La API REST, en el puerto 3000                                            | 1 GB           |
| `worker`          | Riesgo, reportes y alertas                                                | 1 GB           |
| `tenant-migrator` | Crea el esquema de cada universidad nueva                                 | 256 MB         |
| `migrate`         | Se ejecuta en cada despliegue y termina: migraciones, datos base y el rol | sin límite     |
| `redis-cache`     | Caché                                                                     | 192 MB         |
| `redis-security`  | Sesiones, bloqueos y la cola de `worker`                                  | 192 MB         |

`migrate` termina con `Exited (0)`: es lo correcto.

### Antes de empezar

- Un servidor Linux con Docker Engine, Compose v2, Git, Bash y OpenSSL. Recomendado: 6 GB de memoria y 2 CPU.
- Una base de datos **vacía** y un usuario **dueño** de ella con permiso `CREATEROLE`. Staging y producción no comparten servidor PostgreSQL.
- Dos direcciones HTTPS **del mismo dominio** (por ejemplo `becas.example.gov.co` y `api.example.gov.co`). En dominios distintos no se puede iniciar sesión.
- Una cuenta SMTP con TLS. Sin correo nadie puede crear su contraseña.

### Variables

La plantilla es [`deploy/.env.example`](deploy/.env.example). Las obligatorias:

| Variable                                                        | Valor                                                          |
| --------------------------------------------------------------- | -------------------------------------------------------------- |
| `DATABASE_OWNER_URL`                                            | `postgresql://<dueño>:<clave>@<servidor>:5432/<base>`          |
| `DATABASE_URL`                                                  | `postgresql://bdv_app:<clave_app>@<servidor>:5432/<base>`      |
| `DB_APP_PASSWORD`                                               | La misma clave de `bdv_app`, sin codificar                     |
| `REDIS_PASSWORD`                                                | Generada: `openssl rand -hex 32`                               |
| `BETTER_AUTH_SECRET`                                            | Generada igual                                                 |
| `COOKIE_SECRET`                                                 | Generada igual                                                 |
| `BETTER_AUTH_URL`                                               | Dirección pública de la API, con `https` y sin `/api` al final |
| `FRONTEND_URL`                                                  | Dirección pública del frontend                                 |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Tu servidor de correo (587 o 465)                              |

- `DATABASE_URL` empieza por `postgresql://` y su usuario es `bdv_app`, no el dueño. `bdv_app` lo crea el despliegue.
- En las URL, codifica los caracteres especiales (`@` es `%40`); con TLS, añade `?sslmode=require`.

Los límites se pueden cambiar sin tocar el Compose: `API_MEMORY_LIMIT`, `API_CPU_LIMIT`, `API_NODE_HEAP_MB`, `WORKER_MEMORY_LIMIT`, `WORKER_CPU_LIMIT`, `WORKER_NODE_HEAP_MB`, `TENANT_MIGRATOR_MEMORY_LIMIT`, `TENANT_MIGRATOR_CPU_LIMIT` y `REDIS_MEMORY_LIMIT`. La memoria de Node debe quedar unos 256 MB por debajo del límite de su contenedor.

### Producción en un servidor propio

Hay dos casos. En ambos, la aplicación son varios contenedores que Docker Compose levanta juntos, y PostgreSQL va aparte.

#### Caso 1: servidor desde cero

En Ubuntu 22.04 o posterior (64 bits). Primero instalar Docker, Compose, Git y OpenSSL, según la [guía oficial de Docker](https://docs.docker.com/engine/install/ubuntu/):

```sh
sudo apt update
sudo apt install ca-certificates curl git openssl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

sudo tee /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

sudo apt update
sudo apt install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo docker run hello-world
docker compose version
```

Con Docker funcionando, instalar la aplicación:

```sh
sudo git clone https://github.com/Beca-de-tu-vida/bdv-backend.git /opt/bdv-backend
cd /opt/bdv-backend/deploy
sudo ./scripts/lifecycle/install.sh
```

El repositorio es privado: el servidor necesita una credencial con permiso de lectura. Abre al exterior solo los puertos `80` y `443` (y SSH).

#### Caso 2: servidor que ya tiene Docker

Comprobar que está lo necesario y que no hay choques con lo que ya corre:

```sh
docker compose version
git --version && openssl version
sudo ss -ltnp | grep -E ':(3000|80|443) '
free -h && df -h
```

- **Puerto 3000 ocupado:** antes de instalar, crea la configuración con `sudo ./scripts/lifecycle/init-env.sh` y pon otro puerto en `API_PORT` dentro de `deploy/.env`.
- **Memoria:** la aplicación puede usar hasta unos 2,6 GB, además de lo que ya corre.
- **Proxy HTTPS existente:** añade en él la API en lugar de instalar otro.
- **Otros contenedores:** el proyecto se llama `bdv-prod`, con sus propias redes y volúmenes; no toca los demás. No ejecutes limpiezas globales como `docker system prune --volumes`.
- Si el servidor tiene **Dokploy**, mira [Staging en Dokploy](#staging-en-dokploy): ese Compose es para pruebas, no para producción.

Después se instala igual que en el caso 1:

```sh
sudo git clone https://github.com/Beca-de-tu-vida/bdv-backend.git /opt/bdv-backend
cd /opt/bdv-backend/deploy
sudo ./scripts/lifecycle/install.sh
```

#### Qué hace el instalador

`install.sh` pregunta las URL de la base, las direcciones y el correo; genera las claves, arranca y crea el primer administrador. **No instala Docker.**

En los dos casos, después:

1. Comprobar: `curl http://127.0.0.1:3000/health/ready` responde `"status":"ok"` (usa tu `API_PORT` si lo cambiaste).
2. Poner el [proxy HTTPS](deploy/README.md#proxy-https): la API solo escucha en `127.0.0.1`.
3. Programar las [copias de seguridad](deploy/README.md#copias-de-seguridad) y ensayar una restauración antes de cargar datos reales.

### Staging en Dokploy

1. Crear el PostgreSQL de staging.
2. Crear un servicio **Compose** con este repositorio y, en **Compose Path**, `./deploy/compose/docker-compose.dokploy-staging.yml`.
3. Escribir las variables en Dokploy. No hacen falta `COMPOSE_FILE` ni `API_PORT`.
4. En **Domains**: servicio `api`, puerto `3000`, HTTPS.
5. **Deploy**. Después de cambiar variables o dominios, vuelve a desplegar.

El aviso `pull access denied for bdv-api-staging` es normal: la imagen no se descarga, se construye.

### Frontend

En Dokploy, una **Application** con Build Type **Dockerfile**, puerto `3000` y el argumento de construcción `VITE_API_URL=https://<dirección de la API>`. Ese valor se fija al construir: si cambia, hay que reconstruir. Su dirección debe ser la misma de `FRONTEND_URL`.

### Primer administrador

`install.sh` lo crea. En Dokploy, o si se omitió, en la terminal del contenedor `api`:

```sh
cd /app && node dist/create-admin.js --email <correo> --name "<nombre>"
```

Con Compose desde `deploy/`: `docker compose exec api node dist/create-admin.js --email <correo> --name "<nombre>"`. Llega un correo para elegir la contraseña. Solo crea el primero; los demás usuarios se crean desde la aplicación.

### Datos que se cargan solos

Cada despliegue registra, si todavía no existen, la Universidad del Norte, la Universidad Simón Bolívar, la Universidad Libre y la Universidad de la Costa con sus programas. También carga, si faltan, los cinco modelos de calificación de plantilla (en borrador) y la versión 1 del formulario de autorreporte. No modifica lo ya registrado. Fuentes y límites: [datos base](docs/database/base-data.md).

No se cargan periodos, usuarios, estudiantes ni planes de condonación. El orden para dejar el sistema en uso:

1. Revisar las universidades y sus programas (se cargan como diurnos).
2. Crear los operadores.
3. Revisar el modelo de calificación que use cada universidad, publicarlo y asignarlo.
4. Crear el periodo académico.
5. Registrar los estudiantes (uno a uno o desde Excel).
6. Abrir el periodo.

**Nunca ejecutes `npm run seed:demo` en staging o producción:** es solo para desarrollo.

### Actualizar y volver atrás

- **Servidor propio:** `sudo ./scripts/lifecycle/update.sh <etiqueta o commit>`. Hace la copia, construye y reinicia.
- **Dokploy:** volver a desplegar.
- Mientras se aplican las migraciones de las universidades, las consultas consolidadas responden `503`.
- Las migraciones no se deshacen: para volver atrás después de una, hay que restaurar la copia.

### Comprobar y resolver problemas

| Síntoma                                       | Qué revisar                                                                                   |
| --------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `/health` responde pero `/health/ready` no    | La API no llega a PostgreSQL o Redis: URL, red y claves                                       |
| `migrate` no termina en `0`                   | `docker compose logs migrate`: casi siempre es `DATABASE_OWNER_URL` o el permiso `CREATEROLE` |
| `Invalid URL` o no conecta                    | `DATABASE_URL` mal escrita o con caracteres sin codificar                                     |
| No se puede iniciar sesión desde el navegador | API y frontend en dominios distintos, o `FRONTEND_URL` no coincide                            |
| No llega el correo                            | Variables `SMTP_*` y logs de `api`                                                            |
| `Cannot find module '/dist/create-admin.js'`  | Faltó `cd /app`                                                                               |
| Consultas consolidadas en `503`               | Una universidad no terminó de migrar: `./scripts/monitoring/check-tenants.sh`                 |
| Swagger no aparece                            | Es normal: solo se publica fuera de producción. Usa [`openapi.json`](docs/api/openapi.json)   |

- **Nunca uses `docker compose down -v`: borra los archivos.**
- Guarda una copia de `deploy/.env` fuera del servidor.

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
