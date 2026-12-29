# Plan del motor de seguimiento académico (HU-08)

## Componentes

- `AcademicTrackingController` (`academic-tracking.controller.ts`): rutas REST bajo `/api/v1`, validación Zod y Swagger.
- Servicios en `services/`:
  - `TrackingContextService` (`tracking-context.service.ts`): acceso por alcance, bloqueo `SELECT ... FOR UPDATE`, resolución de versión, `conflictOnDatabaseRule`, riesgo y eventos.
  - `TrackingRecordsService` (`tracking-records.service.ts`): creación explícita, consulta por id o por periodo y consulta de historial por corte.
  - `TrackingCutoffGradesService` (`tracking-cutoff-grades.service.ts`): captura `DRAFT`/`SUBMITTED` y corrección de cortes bloqueados.
  - `TrackingMetricsService` (`tracking-metrics.service.ts`): asistencia, asignaturas perdidas, méritos, observaciones e inglés condicional.
  - `TrackingWorkflowService` (`tracking-workflow.service.ts`): máquina de estados (`request-closure`, `close`, `return-for-correction`).
  - `TrackingConsolidatedService` (`tracking-consolidated.service.ts`): consulta paginada y filtrada sobre `public.v_tracking_records`.
- `TrackingEventsListener` (`listeners/tracking-events.listener.ts`): suscriptor en segundo plano a `academic-period.opened` con auditoría y verificación de periodo abierto por IES.
- `GradeCalculator` / `PureGradeCalculator` (`rules/grade-calculator.ts`): cálculo puro con `Decimal` y sin redondeo: el estado se decide con la nota exacta y las notas se truncan a 2 decimales antes de guardarse.
- `RiskEvaluator` (`src/common/ports/risk-evaluator.ts`) conecta el seguimiento con el [motor de riesgo](../risk/plan.md) dentro de la transacción de la ficha.
- `TrackingRecordDao` (fichas), `CutoffGradeDao` (cortes e historial) y `TrackingConsolidatedDao` (lista de todas las IES), cada uno con su implementación Prisma; `tracking-row.ts` y `EffectiveGradingModelDao` / `PrismaEffectiveGradingModelDao` (`dao/`).
- `TrackingRecordMapper` (`mapper/tracking-record.mapper.ts`) y reglas puras (`rules/tracking-validation.rules.ts`, `rules/tracking-model-helpers.ts`).

## Pasos

1. Enums (`TrackingRecordStatus`, `CutoffGradeStatus`, `AcademicStatus`, `TrackingWarningCode`), tipos y puerto `RiskEvaluator`.
2. Reglas puras de validación y motor de cálculo con `Decimal`.
3. Esquemas Zod (`z.strictObject`), DTO (`z.infer`) y mapper.
4. DAO Prisma por esquema de IES (`SELECT ... FOR UPDATE`, `conflictOnDatabaseRule`, historial de cortes y vistas `public.v_*`).
5. Servicios divididos por responsabilidad, listener en segundo plano y controlador en raíz del módulo.
6. Pruebas unitarias por regla, E2E e integración con PostgreSQL (concurrencia y triggers reales).
