# HU-08 · Seguimiento Académico (Fichas, Cortes, Métricas y Consolidado)

Implementado en `src/modules/academic-tracking/` usando las tablas multi-tenant existentes en `prisma/tenant/schema.prisma` (`tracking_records`, `cutoff_grades`, `english_records`), las vistas consolidadas `public.v_*` y los triggers de `20261215000100_grading_rules`.

## Endpoints (`/api/v1`)

Todas las rutas exigen JWT válido (`401` sin sesión), respetan `ScopeService` (`404` fuera del alcance) y validan la entrada con Zod (`z.strictObject`).

| Método y ruta                                                         | Permiso                                                             | Comportamiento                                                                                                                                  |
| --------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/tracking-records`                                        | `tracking-record:create`, `tracking-record:review` o `reports:view` | Lista consolidada paginada (`{ data, meta }`), una fila por estudiante/periodo con filtros y alcance.                                           |
| `POST /api/v1/tracking-records`                                       | `tracking-record:create`                                            | Crea una ficha en `OPEN` para un beneficiario `ACTIVE` en periodo abierto; responde `201` con `Location`.                                       |
| `GET /api/v1/tracking-records/:id`                                    | `tracking-record:create`, `tracking-record:review` o `reports:view` | Detalle de ficha con estructura del modelo vigente, cortes registrados e inglés.                                                                |
| `GET /api/v1/beneficiaries/:beneficiaryId/tracking-records/:periodId` | `tracking-record:create`, `tracking-record:review` o `reports:view` | Obtiene la ficha del periodo. Solo consulta: si no existe responde `404` (la ficha se crea con `POST /tracking-records` o al abrir el periodo). |
| `POST /api/v1/tracking-records/:id/cutoff-grades`                     | `tracking-record:create`                                            | Registra o actualiza un corte en `DRAFT` o `SUBMITTED`, recalcula notas y retorna `warnings` si aplica.                                         |
| `PATCH /api/v1/tracking-records/:id/cutoff-grades/:cutoffId`          | `tracking-record:create`                                            | Corrige un corte `SUBMITTED` con `correctionReason` obligatorio, audita valor anterior/nuevo y recalcula.                                       |
| `PATCH /api/v1/tracking-records/:id/metrics`                          | `tracking-record:create`                                            | Actualiza asistencia, materias perdidas, méritos, observaciones, recomendaciones e inglés `EXTRACURRICULAR`.                                    |
| `POST /api/v1/tracking-records/:id/request-closure`                   | `tracking-record:create`                                            | Pasa `OPEN` / `CORRECTION_PENDING` → `CLOSURE_REQUESTED` validando cortes obligatorios y observaciones.                                         |
| `POST /api/v1/tracking-records/:id/close`                             | `tracking-record:review`                                            | Pasa `CLOSURE_REQUESTED` → `CLOSED` y bloquea edición.                                                                                          |
| `POST /api/v1/tracking-records/:id/return-for-correction`             | `tracking-record:review`                                            | Pasa `CLOSURE_REQUESTED` / `CLOSED` → `CORRECTION_PENDING` con `reason` obligatorio en `returnComment`.                                         |

## Regla de calificación

- Todo el cálculo (cortes ponderados, promedios, proyección y normalización) se hace con `Decimal`, nunca con números flotantes.
- La nota se guarda y se muestra **redondeada** (mitad hacia arriba) a los decimales del modelo (1 decimal en la práctica): `2.95` queda `3.0` y aprueba; `2.94` queda `2.9` y reprueba.
- Aprueba solo si la nota final redondeada es mayor o igual a la mínima y las asignaturas perdidas no pasan del máximo; si no, `FAILED`. El umbral de riesgo no convierte un aprobado en `AT_RISK` (ejemplo 3.45 del §4.4).
- No hay nota final mientras falte un corte obligatorio (todos, si el modelo no marca ninguno); solo una nota **estimada** con los cortes cargados.
- Sin nota final, el estado es `AT_RISK` si la estimada queda bajo el umbral (o la mínima si no hay umbral), la asistencia es baja o hay demasiadas asignaturas perdidas; si no, `IN_PROGRESS` («En curso»), que en la base se guarda como `NULL`.

## Concurrencia y errores

- Cada escritura bloquea la fila de la ficha con `SELECT … FOR UPDATE` dentro de la transacción: dos cortes guardados a la vez se aplican uno tras otro.
- Si una regla de la base rechaza el cambio (`RAISE EXCEPTION` de un trigger, `P0001`, o un `CHECK`, `23514`), la API responde `409` con el mensaje de la regla.

## Verificación de dependencias (motor de calificaciones y riesgo)

- **Modelos de calificación (`src/modules/grading-models/`):** catálogo M1–M4 y promedio, publicación y asignación (`ies_grading_models`) ya implementados.
- **Cálculo de notas (`GradeCalculator` / `PureGradeCalculator`):** resuelto e implementado dentro de `src/modules/academic-tracking/ports/grade-calculator.ts` junto con `PrismaEffectiveGradingModelDao` (resolución de versión vigente por periodo/programa/IES), ya que `BDV-009` aún no existía como módulo independiente.
- **Motor de riesgo (`RiskEvaluator`):** conectado mediante puerto abstracto con adaptador `PendingRiskEvaluator` (no-op) y eventos de dominio (`tracking-record.updated`, `tracking-record.status-changed`) a la espera de la Fase 8 (`risk-engine`).
