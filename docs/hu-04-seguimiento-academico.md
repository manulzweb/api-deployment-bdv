# Seguimiento Académico (Fichas, Cortes, Métricas y Consolidado)

Implementado en `src/modules/academic-tracking/` usando las tablas multi-tenant existentes en `prisma/tenant/schema.prisma` (`tracking_records`, `cutoff_grades`, `english_records`), las vistas consolidadas `public.v_*` y los triggers de `20261215000100_grading_rules`.

## Endpoints (`/api/v1`)

Todas las rutas exigen JWT válido (`401` sin sesión), respetan `ScopeService` (`404` fuera del alcance) y validan la entrada con Zod (`z.strictObject`).

| Método y ruta                                                         | Permiso                                                             | Comportamiento                                                                                                  |
| --------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/tracking-records`                                        | `tracking-record:create`, `tracking-record:review` o `reports:view` | Lista consolidada paginada (`{ data, meta }`), una fila por estudiante/periodo con filtros y alcance.           |
| `POST /api/v1/tracking-records`                                       | `tracking-record:create`                                            | Crea una ficha en `OPEN` para un beneficiario `ACTIVE` en periodo abierto; responde `201` con `Location`.       |
| `GET /api/v1/tracking-records/:id`                                    | `tracking-record:create`, `tracking-record:review` o `reports:view` | Detalle de ficha con estructura del modelo vigente, cortes registrados e inglés.                                |
| `GET /api/v1/beneficiaries/:beneficiaryId/tracking-records/:periodId` | `tracking-record:create`, `tracking-record:review` o `reports:view` | Obtiene la ficha; si no existe, el periodo está abierto y el usuario puede crear fichas, la crea dinámicamente. |
| `POST /api/v1/tracking-records/:id/cutoff-grades`                     | `tracking-record:create`                                            | Registra o actualiza un corte en `DRAFT` o `SUBMITTED`, recalcula notas y retorna `warnings` si aplica.         |
| `PATCH /api/v1/tracking-records/:id/cutoff-grades/:cutoffId`          | `tracking-record:create`                                            | Corrige un corte `SUBMITTED` con `correctionReason` obligatorio, audita valor anterior/nuevo y recalcula.       |
| `PATCH /api/v1/tracking-records/:id/metrics`                          | `tracking-record:create`                                            | Actualiza asistencia, materias perdidas, méritos, observaciones, recomendaciones e inglés `EXTRACURRICULAR`.    |
| `POST /api/v1/tracking-records/:id/request-closure`                   | `tracking-record:create`                                            | Pasa `OPEN` / `CORRECTION_PENDING` → `CLOSURE_REQUESTED` validando cortes obligatorios y observaciones.         |
| `POST /api/v1/tracking-records/:id/close`                             | `tracking-record:review`                                            | Pasa `CLOSURE_REQUESTED` → `CLOSED` y bloquea edición.                                                          |
| `POST /api/v1/tracking-records/:id/return-for-correction`             | `tracking-record:review`                                            | Pasa `CLOSURE_REQUESTED` / `CLOSED` → `CORRECTION_PENDING` con `reason` obligatorio en `returnComment`.         |

## Verificación de dependencias (motor de calificaciones y riesgo)

- **Modelos de calificación (`src/modules/grading-models/`):** catálogo M1–M4 y promedio, publicación y asignación (`ies_grading_models`) ya implementados.
- **Cálculo de notas (`GradeCalculator` / `PureGradeCalculator`):** resuelto e implementado dentro de `src/modules/academic-tracking/ports/grade-calculator.ts` junto con `PrismaEffectiveGradingModelDao` (resolución de versión vigente por periodo/programa/IES), ya que `BDV-009` aún no existía como módulo independiente.
- **Motor de riesgo (`RiskEvaluator`):** conectado mediante puerto abstracto con adaptador `PendingRiskEvaluator` (no-op) y eventos de dominio (`tracking-record.updated`, `tracking-record.status-changed`) a la espera de la Fase 8 (`risk-engine`).
