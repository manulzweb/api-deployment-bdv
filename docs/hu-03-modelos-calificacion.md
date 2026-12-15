# HU-03: Configuración de Modelos de Calificación

Alineado con `EP-BE-03` (`HU-BE-03.1` a `HU-BE-03.3`) del Backlog de Backend, el flujo `F1` (pasos 3 y 4) y la sección 4 del Diseño Funcional v1.0. Corresponde a `BDV-003` en Azure DevOps. El versionado y la herencia (`HU-BE-03.4` y `HU-BE-03.5`, `BDV-004`) y el cálculo de notas (`HU-BE-03.6`, `BDV-009`) quedan para sus historias.

## Modelo de datos

Usa las tablas de `schema.prisma` (versión B) sin cambios; los modelos viven en `public` y son comunes a todas las IES:

- `grading_models`: cabecera con código único y tipo, `CUTOFFS` (por cortes) o `SINGLE_GRADE` (nota única).
- `grading_model_versions`: escala, decimales, nota mínima, umbral de riesgo, periodicidad, asistencia, inglés, méritos y materias perdidas. Estado `DRAFT` → `PUBLISHED`; una versión publicada no se edita (también lo impide un trigger).
- `cutoff_configs` o `single_grade_configs`: una sola configuración por versión, según el tipo.
- `grading_model_components`: los cortes o notas (posición 1 a 6 en cortes, 1 a 5 en notas; nombre y peso).
- `promotion_rules` y `risk_rules`: reglas propias de la versión.
- `ies_grading_models`: qué versión usa una IES, o uno de sus programas, desde un periodo.

| Plantilla | Tipo           | Configuración                                     |
| --------- | -------------- | ------------------------------------------------- |
| M1        | `CUTOFFS`      | `gradeType: WEIGHTED`; los pesos suman 100.       |
| M2        | `CUTOFFS`      | `gradeType: CUMULATIVE`; la final es el último.   |
| M3        | `CUTOFFS`      | `gradeType: PROGRESS` con `projectProgress`.      |
| M4        | `SINGLE_GRADE` | `mode: DIRECT`; una sola nota.                    |
| AVERAGE   | `SINGLE_GRADE` | `mode: AVERAGE`; 2 a 5 notas, simple o ponderado. |

M5 (por créditos), M6 (escala cualitativa) y M7 (personalizado) quedan fuera del MVP.

## Endpoints (`src/modules/grading-models/`)

Todas las rutas exigen sesión (`401` sin token) y responden `200` salvo las creaciones (`201`, con cabecera `Location`). Las listas se paginan con `page` y `limit` y responden `{ data, meta }`.

| Método y ruta                                          | Permiso                                    | Comportamiento                                                                                                                                                                   |
| ------------------------------------------------------ | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/grading-model-templates`                  | `grading-model:configure`                  | Plantillas M1 a M4 y promedio; cada `body` es un cuerpo válido para crear un modelo.                                                                                             |
| `POST /api/v1/grading-models`                          | `grading-model:configure` (solo ADMIN)     | Crea el modelo con su versión 1 en `DRAFT` (responde el modelo; `versions[0].id` es el borrador). Código único sin distinguir mayúsculas (`409`); contenido incoherente (`400`). |
| `GET /api/v1/grading-models`                           | cualquier usuario                          | Filtros `modelType` y `search` (código o nombre), ordenados por código, con el resumen de sus versiones.                                                                         |
| `GET /api/v1/grading-models/:id`                       | cualquier usuario                          | `404` si no existe.                                                                                                                                                              |
| `GET /api/v1/grading-model-versions/:id`               | cualquier usuario                          | Versión completa: escala, configuración, componentes con su `id` y reglas.                                                                                                       |
| `PATCH /api/v1/grading-model-versions/:id`             | `grading-model:configure` (solo ADMIN)     | Reemplaza todo el contenido de un `DRAFT`; `409` si ya está publicado.                                                                                                           |
| `POST /api/v1/grading-model-versions/:id/publish`      | `grading-model:configure` (solo ADMIN)     | `DRAFT` → `PUBLISHED`; guarda quién y cuándo. `400` con la lista de problemas si no cumple las reglas bloqueantes.                                                               |
| `POST /api/v1/ies/:iesId/grading-model-assignments`    | `grading-model:configure` y alcance de IES | Pone una versión `PUBLISHED` en vigor desde un periodo, para la IES o un programa, y cierra la anterior. La primera activa la IES.                                               |
| `GET /api/v1/ies/:iesId/grading-model-assignments`     | cualquier usuario                          | Asignaciones de la IES, la más reciente primero. `404` fuera del alcance del usuario.                                                                                            |
| `GET /api/v1/ies/:iesId/grading-model-assignments/:id` | cualquier usuario                          | Una asignación; `404` si es de otra IES o está fuera del alcance.                                                                                                                |

Reglas al guardar un borrador (`400`), las mismas que los CHECK de la migración: `scaleMin < scaleMax`; nota mínima, umbral de riesgo y nota de inglés dentro de la escala; asistencia, inglés y materias perdidas solo cuando se siguen; la configuración que corresponde al tipo; 1 a 6 cortes con nombres únicos; pesos solo en cortes ponderados o promedio ponderado.

Reglas al publicar (`400`): además, en los modelos con pesos cada componente tiene peso y suman exactamente 100,00.

Reglas al asignar: si se indica `programId`, debe ser un programa de esa IES (`404`); la versión debe estar `PUBLISHED` (`409`), el periodo debe existir (`404`), no estar cerrado ni él ni ningún periodo posterior, para todas las IES o solo para esa (`409`), y empezar después de las asignaciones anteriores del mismo destino (`409`). Puede asignar el ADMIN, o un IES_OPERATOR si su IES delega el modelo (`403` si no).

`AssignedGradingModelAvailability` responde a IES si una institución ya tiene un modelo en vigor, así que `PATCH /api/v1/ies/:id` ya puede pasarla a `ACTIVE`. Al asignar se llama a `IesService.handleGradingModelPublished` y se publica `grading-model.assigned`.

Pruebas: unitarias de reglas, servicios y mapper; e2e de las rutas; e integración (`test/grading-models.integration-spec.ts`) contra PostgreSQL con Testcontainers, donde también actúan los triggers de `20261215000000_grading_rules`.

## Estructura

- `grading-models.controller.ts` y `grading-model-assignments.controller.ts`: rutas y Swagger.
- `services/grading-models.service.ts`: plantillas, alta, consultas y edición de borradores.
- `services/grading-model-publication.service.ts`: publicación.
- `services/grading-model-assignments.service.ts`: asignaciones, activación de la IES y evento.
- `rules/`: reglas puras de borrador y publicación, y las plantillas.
- `dao/`: `GradingModelDao`, `GradingModelAssignmentDao` y `ClosedPeriodDao` (clases abstractas) con su implementación Prisma. `ClosedPeriodDao` lee `academic_periods` y `period_ies_configs` con la misma regla que `bdv_assert_period_not_closed`. Las versiones en memoria para pruebas están en `test/support/in-memory-grading-models.ts`.
- `schemas/`, `dto/` y `mapper/` siguen la misma estructura que IES y periodos.
- `grading-model-availability.adapter.ts`: implementa el puerto `GradingModelAvailability` de IES. El módulo es global solo para que IES lo encuentre sin importarlo; si no está cargado, IES responde como antes.

## Pendiente

1. Exponer `delegatesGradingModel` en la entidad IES (HU-01) para que un operador con delegación pueda asignar modelos.
2. Nueva versión desde una publicada y resolución del modelo vigente (`BDV-004`), y cálculo de notas (`BDV-009`).
