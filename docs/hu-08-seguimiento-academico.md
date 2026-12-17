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
| `GET /api/v1/tracking-records/:id/cutoff-grades/:cutoffId/history`    | `tracking-record:create`, `tracking-record:review` o `reports:view` | Devuelve el historial cronológico de creación y correcciones del corte (usuario, fecha, motivo, valor anterior y nuevo).                        |
| `PATCH /api/v1/tracking-records/:id/metrics`                          | `tracking-record:create`                                            | Actualiza asistencia, materias perdidas, méritos, observaciones, recomendaciones e inglés `EXTRACURRICULAR`.                                    |
| `POST /api/v1/tracking-records/:id/request-closure`                   | `tracking-record:create`                                            | Pasa `OPEN` / `CORRECTION_PENDING` → `CLOSURE_REQUESTED` validando cortes obligatorios y observaciones.                                         |
| `POST /api/v1/tracking-records/:id/close`                             | `tracking-record:review`                                            | Pasa `CLOSURE_REQUESTED` → `CLOSED` y bloquea edición.                                                                                          |
| `POST /api/v1/tracking-records/:id/return-for-correction`             | `tracking-record:review`                                            | Pasa `CLOSURE_REQUESTED` / `CLOSED` → `CORRECTION_PENDING` con `reason` obligatorio en `returnComment`.                                         |

## Regla de calificación

- Todo el cálculo (cortes ponderados, promedios, proyección y normalización) se hace con `Decimal`, nunca con números flotantes.
- Los borradores (`DRAFT`) nunca participan en `estimatedGrade`, `finalGrade`, `academicStatus` ni en la alerta `SHARP_GRADE_DROP`.
- La nota se guarda y se muestra **redondeada** mitad hacia arriba (`ROUND_HALF_UP`) a los decimales del modelo (`version.decimals`), y las notas de entrada deben respetar esa precisión.
- `NF` se calcula únicamente cuando todos los componentes del modelo están en `SUBMITTED`. En cortes ponderados (`WEIGHTED`), `NF` divide por el peso total configurado (`100`), excluyendo solo cortes marcados `notGraded` bajo política `EXCLUDE`.
- Aprueba solo si `NF >= passingGrade` y las asignaturas perdidas no superan `maxFailedSubjects`; si no, `FAILED`. Sin `NF`, el estado es `AT_RISK` si la estimada queda bajo `riskThreshold ?? passingGrade`, la asistencia es baja o hay exceso de pérdidas; si no, `IN_PROGRESS` (`NULL` en base de datos).
- En `M2`/`M3` bajo política `ZERO`, un corte `notGraded` conserva la última nota acumulada válida y solo asigna `0` si ningún corte tiene nota.
- En `M3` (`PROGRESS`), `cumulativeGrade` representa puntos acumulados: `NE` proyecta rechazando `400` si excede `scaleMax`, y `NF` nunca proyecta.
- Las métricas (`attendancePct`, `failedSubjects`, `merits`) solo se aceptan si el modelo las habilita (`tracks* = true`). El módulo de inglés `EXTRACURRICULAR` admite escala numérica propia (`>= 0`) y `passed` se calcula siempre en servidor (`grade >= englishPassingGrade`).

## Concurrencia y errores

- Cada escritura bloquea la fila de la ficha con `SELECT … FOR UPDATE` dentro de la transacción y revalida el estado y la secuencia de cortes ya con el bloqueo adquirido.
- Si una regla de la base rechaza el cambio (`RAISE EXCEPTION` de un trigger, `P0001`, o un `CHECK`, `23514`), la API responde `409` con el mensaje de la regla.

## Alcance y dependencias

- **Modelos de calificación (`src/modules/grading-models/`):** catálogo M1–M4 y promedio, publicación y asignación (`ies_grading_models`) ya implementados. El cambio de versión en periodo abierto (§4.6) se coordina en `BDV-004`.
- **Cálculo de notas (`GradeCalculator` / `PureGradeCalculator`):** implementado en `src/modules/academic-tracking/rules/grade-calculator.ts` junto con `PrismaEffectiveGradingModelDao` (`pickEffectiveVersionId`).
- **Motor de riesgo (`RiskEvaluator`):** puerto compartido en `src/common/ports/risk-evaluator.ts` con adaptador `PendingRiskEvaluator` a la espera de `BDV-010`.
- **Pendientes fuera de HU-08:** adjuntar soporte oficial en `evidences` (F4 #6) y exportación institucional XLSX (F4 #9, §14.2).
