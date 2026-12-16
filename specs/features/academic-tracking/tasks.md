# Tareas del motor de seguimiento académico

- [x] TRK-T001: Enums (`TrackingRecordStatus`, `CutoffGradeStatus`, `AcademicStatus`) y estructura modular en `src/modules/academic-tracking/`.
- [x] TRK-T002: Puerto `GradeCalculator` (`PureGradeCalculator` M1–M4 y promedio) y puerto `RiskEvaluator` (`PendingRiskEvaluator`).
- [x] TRK-T003: Reglas puras de validación (periodo abierto, escala, fechas, orden de cortes, avance creciente, inglés condicional, variación brusca y transiciones).
- [x] TRK-T004: Esquemas Zod estrictos (`z.strictObject`), DTO (`z.infer`) y `TrackingRecordMapper`.
- [x] TRK-T005: `PrismaEffectiveGradingModelDao` y `PrismaTrackingRecordDao` sobre esquemas por IES y vistas `public.v_*` (incluyendo reapertura en 2 pasos de cortes `SUBMITTED`).
- [x] TRK-T006: `TrackingRecordsService`, `TrackingConsolidatedService` y `TrackingEventsListener` (`academic-period.opened`).
- [x] TRK-T007: `AcademicTrackingController` con RBAC, alcance y OpenAPI actualizado.
- [x] TRK-T008: Pruebas unitarias, e2e y de integración con PostgreSQL y triggers reales.
