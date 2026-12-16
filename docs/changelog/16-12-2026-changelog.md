# Changelog — 16/12/2026

- Motor de seguimiento académico (`src/modules/academic-tracking/`):
  - Gestión de fichas de seguimiento por esquema de IES (`tracking_records`, `cutoff_grades`, `english_records` en `prisma/tenant/schema.prisma`) y vistas consolidadas (`public.v_*`).
  - Resolución del modelo de calificación vigente desde `public.ies_grading_models` (`PrismaEffectiveGradingModelDao`) y motor puro de cálculo de notas `GradeCalculator` / `PureGradeCalculator` (M1–M4 y promedio, normalizada `0–100`, políticas `EXCLUDE`/`ZERO` y `AcademicStatus`).
  - Validaciones de periodo abierto (`PeriodIesService.canWriteGrades`), escala, fechas en hora Colombia, secuencia estricta de cortes, `progressPct` creciente, inglés condicional (`EXTRACURRICULAR`), observaciones obligatorias en `AT_RISK`/`FAILED`, alerta `SHARP_GRADE_DROP` (> 20 % de la escala) y corrección de cortes `SUBMITTED` con motivo obligatorio y auditoría en `AuditLogger`.
  - Máquina de estados (`OPEN` → `CLOSURE_REQUESTED` → `CLOSED` / `CORRECTION_PENDING`) y generación automática en lote al abrir periodo (`TrackingEventsListener` suscrito a `academic-period.opened` con `skipDuplicates: true`).
  - Puerto abstracto `RiskEvaluator` (`PendingRiskEvaluator`) y eventos `tracking-record.updated` / `tracking-record.status-changed` listos para Fase 8.
  - Pruebas unitarias, e2e y de integración con PostgreSQL real (Testcontainers), y actualización del contrato `docs/openapi.json`.
