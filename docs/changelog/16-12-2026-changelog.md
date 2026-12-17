# Changelog — 16/12/2026

- Motor de seguimiento académico (`src/modules/academic-tracking/`):
  - Gestión de fichas de seguimiento por esquema de IES (`tracking_records`, `cutoff_grades`, `english_records` en `prisma/tenant/schema.prisma`) y vistas consolidadas (`public.v_*`).
  - Resolución del modelo de calificación vigente desde `public.ies_grading_models` (`PrismaEffectiveGradingModelDao`) y motor puro de cálculo de notas `GradeCalculator` / `PureGradeCalculator` (M1–M4 y promedio, normalizada `0–100`, políticas `EXCLUDE`/`ZERO` y `AcademicStatus`).
  - Validaciones de periodo abierto (`PeriodIesService.canWriteGrades`), escala, fechas en hora Colombia, secuencia estricta de cortes, `progressPct` creciente, inglés condicional (`EXTRACURRICULAR`), observaciones obligatorias en `AT_RISK`/`FAILED`, alerta `SHARP_GRADE_DROP` (> 20 % de la escala) y corrección de cortes `SUBMITTED` con motivo obligatorio y auditoría en `AuditLogger`.
  - Máquina de estados (`OPEN` → `CLOSURE_REQUESTED` → `CLOSED` / `CORRECTION_PENDING`) y generación automática en lote al abrir periodo (`TrackingEventsListener` suscrito a `academic-period.opened` con `skipDuplicates: true`).
  - Puerto abstracto `RiskEvaluator` (`PendingRiskEvaluator`) y eventos `tracking-record.updated` / `tracking-record.status-changed` listos para la integración posterior del motor de riesgo (`BDV-010`).
  - Pruebas unitarias, e2e y de integración con PostgreSQL real (Testcontainers), y actualización del contrato `docs/openapi.json`.
- Correcciones del seguimiento académico tras la revisión del PR (HU-08):
  - Regla de calificación: cálculo con `Decimal` (sin errores de flotantes), notas redondeadas mitad hacia arriba a los decimales del modelo (2.95 → 3.0 aprueba, 2.94 → 2.9 reprueba) y aprobación si la nota final redondeada es ≥ mínima.
  - Sin nota final mientras falten cortes (solo la estimada); estado `IN_PROGRESS` («En curso») sin nota final, y el umbral de riesgo ya no tapa un aprobado.
  - `GET /beneficiaries/:beneficiaryId/tracking-records/:periodId` solo consulta: la ficha se crea con `POST /tracking-records` o al abrir el periodo.
  - `SELECT … FOR UPDATE` sobre la ficha en cada escritura y `409` cuando un trigger (`P0001`) o un `CHECK` (`23514`) rechaza el cambio.
