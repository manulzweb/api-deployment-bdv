# Beca de tu Vida — Backend

API de la plataforma Beca de tu Vida: instituciones (IES), periodos académicos, beneficiarios, autenticación y bitácora.

**Tecnologías:** NestJS 12, TypeScript, Prisma 7, PostgreSQL 16, better-auth, Zod y Vitest.

## Requisitos

- Node.js 22
- Docker con Docker Compose

## Correr en local

1. Copia la configuración. Ya trae todos los valores de desarrollo, así que no hay que editar nada:

   ```sh
   cp .env.example .env
   ```

2. Levanta la API, PostgreSQL y Redis:

   ```sh
   docker compose up --build --watch
   ```

Al arrancar, el contenedor `api` aplica las migraciones pendientes: primero las de `public` y
luego las del esquema de cada IES. Para aplicar una migración nueva, vuelve a ejecutar el comando
anterior. Para usar Prisma fuera de Compose, define `DATABASE_URL` en `.env` (hay un ejemplo en el
archivo).

Las contraseñas y secretos de `.env.example` son públicos: sirven solo para tu máquina. En un
despliegue genera los tuyos, por ejemplo con `openssl rand -hex 32`. `BETTER_AUTH_SECRET` y
`COOKIE_SECRET` necesitan 32 caracteres o más.

### Datos de demostración

Con `NODE_ENV` igual a `development` o `test`, el arranque carga la [demo](specs/seeders.md): un año
de uso con cuatro IES, 20 programas y 450 becarios simulados. La API tarda unos minutos en calcular el
riesgo; hasta entonces el semáforo aparece «Sin información».

La semilla solo agrega filas y no cambia contraseñas ya creadas. Si tienes datos de una carga
anterior o cambias `SEED_PASSWORD`, empieza de cero (borra la base, Redis y los archivos subidos):

```sh
docker compose down -v
docker compose up -d --build
```

Todas las cuentas usan `SEED_PASSWORD`, que en `.env.example` es `Password123!`.

| Rol            | Correos de prueba                                       |
| -------------- | ------------------------------------------------------- |
| `ADMIN`        | `admin@example.com`                                     |
| `SUPERVISOR`   | `supervisor@example.com`                                |
| `IES_OPERATOR` | `operator.{uninorte,unisimon,unilibre,cuc}@example.com` |
| `STUDENT`      | `beca.uninorte.1@example.com`                           |

| Recurso            | Dirección                              |
| ------------------ | -------------------------------------- |
| API                | `http://localhost:3000/api/v1`         |
| Estado             | `http://localhost:3000/health`         |
| Swagger            | `http://localhost:3000/api/docs`       |
| Contrato (OpenAPI) | [docs/openapi.json](docs/openapi.json) |

Swagger no se publica con `NODE_ENV=production`.

Los archivos que suben los estudiantes quedan en el volumen `evidence_data`, una carpeta por IES y por
estudiante. Ver [almacenamiento de archivos](docs/guides/almacenamiento-archivos.md).

## Comandos

El proyecto Node vive en `app/`: los comandos se ejecutan desde ahí (`cd app` y `npm install` la primera vez). `.env` sigue en la raíz, junto a `docker-compose.yml`.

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

Cada versión se publica en [Releases](https://github.com/Beca-de-tu-vida/bdv-backend/releases) con sus notas. El proceso está en [CONTRIBUTING.md](.github/CONTRIBUTING.md#publicar-una-versión).

## Documentación

- [Cómo contribuir y publicar versiones](.github/CONTRIBUTING.md)
- [Seguridad](.github/SECURITY.md)
- [Diseño funcional](docs/diseno-funcional/diseno-funcional-v1.0.md) ([PDF](docs/diseno-funcional/diseno-funcional-v1.0.pdf))
- [Arquitectura](specs/architecture.md), [API](specs/api.md), [base de datos](specs/database.md) y [estado de los requisitos](specs/requirements.md)
- Historias: `specs/features/<funcionalidad>/` (requisitos en `spec.md`, componentes en `plan.md`, pendientes en `tasks.md`)
- [Auditorías](docs/audits/README.md) y [decisiones de arquitectura](docs/adr/)
- [Registro de cambios](docs/changelog/README.md)
