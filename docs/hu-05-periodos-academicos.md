# HU-05: Gestión de Periodos Académicos y Ventanas Operativas

Alineado con `EP-BE-04` (`HU-BE-04.1` a `HU-BE-04.4`) del Backlog de Backend, el flujo `F2` y las secciones 10, 11 y 12 del Diseño Funcional v1.0.

## Endpoints (`src/modules/academic-periods/academic-periods.controller.ts`)

Todas las rutas exigen sesión (`401` sin token) y responden `200` salvo la creación (`201`).

| Método y ruta                                                        | Permiso                                             | Comportamiento                                                                         |
| -------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `POST /api/v1/academic-periods`                                      | `ies:configure` (ADMIN)                             | Crea el periodo en `SCHEDULED`. Código único sin distinguir mayúsculas (`409`).        |
| `GET /api/v1/academic-periods`                                       | cualquier usuario                                   | Filtros `status` y `search` (código); del más reciente al más antiguo.                 |
| `GET /api/v1/academic-periods/:id`                                   | cualquier usuario                                   | `404` si no existe.                                                                    |
| `PATCH /api/v1/academic-periods/:id`                                 | `ies:configure` (ADMIN)                             | No acepta `status`. Las fechas de un periodo `CLOSED` no se pueden editar (`409`).     |
| `POST /api/v1/academic-periods/:id/open`                             | `ies:configure` (ADMIN)                             | `SCHEDULED` → `OPEN`; publica `academic-period.opened` al terminar la transacción.     |
| `POST /api/v1/academic-periods/:id/close`                            | `period-closure:approve` (ADMIN)                    | `OPEN` → `CLOSED` para todas las IES; `reason` opcional.                               |
| `POST /api/v1/academic-periods/:id/reopen`                           | `period:reopen` (ADMIN)                             | `CLOSED` → `OPEN`; `reason` obligatorio.                                               |
| `POST /api/v1/academic-periods/:periodId/ies/:iesId/extend-deadline` | `ies:configure` (ADMIN)                             | Fecha estrictamente posterior al plazo vigente de la IES y `reason` obligatorio.       |
| `POST /api/v1/academic-periods/:periodId/ies/:iesId/close`           | `period-closure:approve` o `period-closure:request` | Cierra un periodo `OPEN` para una IES. Un IES_OPERATOR solo la suya (`404` para otra). |

Reglas de fechas: `startDate < gradeDeadline <= endDate`, y cada ventana de cortes o autorreportes empieza antes de terminar y cabe en el periodo. Las fechas aceptan ISO 8601 con o sin hora.

`PeriodIesService.canWriteGrades({ periodId, iesId }, date?)` indica a otros módulos si una IES puede cargar notas: periodo `OPEN`, IES sin cierre propio y fecha dentro del plazo efectivo (la ampliación si es posterior al cierre ordinario).

## Estructura

- `services/academic-periods.service.ts`: alta, consultas y edición.
- `services/period-lifecycle.service.ts`: abrir, cerrar y reabrir mediante una única transición auditada.
- `services/period-ies.service.ts`: ampliación de plazo, cierre por IES y `canWriteGrades`.
- `rules/`: reglas puras del calendario y del plazo efectivo.
- `schemas/`, `dto/` y `repositories/` siguen la misma estructura que IES y beneficiarios.

## Pendiente

1. Tablas `academic_periods` y `period_ies_configs` en `schema.prisma` con sus repositorios Prisma (hoy en memoria).
2. Conectar `AuditLogger` a la bitácora de HU-24 y `EventPublisher` a un bus de eventos cuando haya suscriptores.
3. Decisión funcional (`HU-BE-04.4` frente a la sección 11): si el IES_OPERATOR cierra directamente su IES o solo lo solicita para que ADMIN lo apruebe. Hoy puede cerrarlo directamente, como en la versión original.
