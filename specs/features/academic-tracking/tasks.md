# Tareas del motor de seguimiento académico (HU-08)

- [x] TRK-T001: Enums (`TrackingRecordStatus`, `CutoffGradeStatus`, `AcademicStatus`, `TrackingWarningCode`) y estructura modular en `src/modules/academic-tracking/`.
- [x] TRK-T002: Motor puro `GradeCalculator` (`rules/grade-calculator.ts` con `Decimal`, sin redondeo: estado con la nota exacta y truncado a 2 decimales al guardar) y puerto compartido `RiskEvaluator` (`src/common/ports/risk-evaluator.ts`).
- [x] TRK-T003: Reglas puras de validación (periodo abierto, escala y decimales, M3 acumulado, métricas según modelo, inglés en escala propia, orden de cortes, `progressPct` creciente, variación brusca y transiciones).
- [x] TRK-T004: Esquemas Zod estrictos (`z.strictObject`), DTO (`z.infer`), `TrackingRecordMapper` e historial de correcciones por corte.
- [x] TRK-T005: `PrismaEffectiveGradingModelDao` (con `pickEffectiveVersionId` compartido) y `PrismaTrackingRecordDao` (`SELECT ... FOR UPDATE`, `conflictOnDatabaseRule` para `P0001`/`23514`, vistas `public.v_*` con conteo consistente y lectura de `audit_logs`).
- [x] TRK-T006: Servicios divididos (`TrackingContextService`, `TrackingRecordsService`, `TrackingCutoffGradesService`, `TrackingMetricsService`, `TrackingWorkflowService`, `TrackingConsolidatedService`) y `TrackingEventsListener` en segundo plano con auditoría.
- [x] TRK-T007: `AcademicTrackingController` con RBAC, alcance, historial de cortes y `docs/api/openapi.json` actualizado.
- [x] TRK-T008: Pruebas unitarias por regla, E2E e integración en PostgreSQL real (incluyendo concurrencia `FOR UPDATE` y disparo real de trigger `P0001`).
