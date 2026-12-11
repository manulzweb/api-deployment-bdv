# HU-01: Administración de Instituciones de Educación Superior (IES)

Alineado con `HU-BE-02.1` del Backlog de Backend, el flujo `F1` (paso 1) y las secciones 10, 11 y 12 del Diseño Funcional v1.0.

## Endpoints (`src/ies/ies.controller.ts`)

Todas las rutas exigen sesión (`401` sin token).

| Método y ruta           | Permiso                  | Comportamiento                                                                                                              |
| ----------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/ies`      | `ies:configurar` (ADMIN) | Crea la IES en `BORRADOR`. El NIT se guarda sin espacios y es único sin distinguir mayúsculas (`409`).                      |
| `GET /api/v1/ies`       | cualquier usuario        | Filtros `estado` y `search` (nombre o NIT). Un OPERADOR solo ve su IES; un ESTUDIANTE recibe una lista vacía.               |
| `GET /api/v1/ies/:id`   | cualquier usuario        | `404` si no existe o está fuera del alcance del usuario, para no revelar su existencia.                                     |
| `PATCH /api/v1/ies/:id` | `ies:configurar` (ADMIN) | Cambia nombre, NIT, contacto o estado; `motivo` queda en la bitácora. Pasar a `ACTIVA` exige un modelo `PUBLICADO` (`409`). |

`IesService.handleGradingModelPublished` activa una IES en `BORRADOR` cuando se publica su primer modelo de calificación; repetir el evento no tiene efecto.

## Estructura

- `schemas/`: validación Zod de entradas y respuestas (también genera el OpenAPI).
- `dto/`: tipos inferidos de los schemas.
- `repositories/`: `IesRepository` (clase abstracta) y su implementación en memoria.
- `grading-model-availability.ts`: consulta de modelos publicados; responde `false` hasta que exista HU-03.

## Pendiente

1. Tabla `ies` en `schema.prisma` y un `PrismaIesRepository` que sustituya al repositorio en memoria (los datos se pierden al reiniciar).
2. Conectar `AuditLogger` (hoy `NoopAuditLogger`) a la bitácora de HU-24 cuando las IES estén en la base de datos.
3. Conectar `GradingModelAvailability` y el evento `grading-model.published` al módulo de modelos de calificación (HU-03).
