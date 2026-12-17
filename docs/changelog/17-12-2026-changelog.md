# Changelog — 17/12/2026

- `[2026-12-17 09:42] [Fixed / Refactor]` Correcciones completas tras la revisión del PR #65 (`feature/hu-08-seguimiento-academico` / HU-08):
  - **Cálculo de notas y validaciones (`rules/grade-calculator.ts`, `rules/tracking-validation.rules.ts`, `rules/tracking-model-helpers.ts`):**
    - Exclusión de borradores (`DRAFT`) en `estimatedGrade`, `finalGrade`, `academicStatus` y alertas `SHARP_GRADE_DROP` (y restricción de `SHARP_GRADE_DROP` únicamente a modelos `CUTOFFS`).
    - Cálculo de `finalGrade` únicamente cuando todos los componentes están en `SUBMITTED` y división de `NF` ponderada por el peso total configurado (`100`, excluyendo solo `notGraded` bajo política `EXCLUDE`).
    - Validación de precisión decimal de entrada contra `version.decimals` (`400`).
    - Corrección de política `ZERO` en `M2`/`M3` para conservar la última nota acumulada válida cuando un corte posterior es `notGraded`.
    - En `M3` (`PROGRESS`), validación `400` cuando la proyección supera `scaleMax` (eliminando el recorte silencioso) y exclusión de proyección sobre `NF`.
    - Validación `400` para métricas deshabilitadas por el modelo (`tracksAttendance`, `tracksFailedSubjects`, `tracksMerits`), eliminación de `passed` editable en entrada de inglés (cálculo exclusivo en servidor) y soporte de escala propia (`>= 0`) para inglés extracurricular.
  - **Concurrencia, DAO y eventos (`services/`, `dao/`, `listeners/`):**
    - Movimiento de `validateCutoffInput` y validaciones de estado/secuencia dentro de `runInIes` tras adquirir `SELECT … FOR UPDATE` (`findByIdInIesForUpdate`).
    - Envoltura de escrituras del DAO con `conflictOnDatabaseRule` (`P0001`/`23514` → `409`), error explícito con log cuando faltan las vistas consolidadas `public.v_*` y `JOIN` equivalentes en `COUNT(*)` de `findConsolidated`.
    - Refactorización de `tracking-records.service.ts` en servicios enfocados (`TrackingContextService`, `TrackingRecordsService`, `TrackingCutoffGradesService`, `TrackingMetricsService`, `TrackingWorkflowService`), uso de enums `AuditAction` y `TrackingWarningCode`, eliminación de ternarios anidados y código duplicado, traslado de `RiskEvaluator` a `src/common/ports/risk-evaluator.ts`, `GradeCalculator` a `rules/`, `tracking-row.ts` en `dao/` y `academic-tracking.controller.ts` en raíz del módulo.
    - Ejecución asíncrona no bloqueante en `TrackingEventsListener` (`academic-period.opened`) con verificación `canWriteGrades` por IES, resolución compartida `pickEffectiveVersionId` y auditoría `AuditAction.CREATE` en `audit_logs`.
  - **Trazabilidad, pruebas y documentación (`F4 #7`, `AGENTS.md`):**
    - Nuevo endpoint `GET /api/v1/tracking-records/:id/cutoff-grades/:cutoffId/history` para consultar el historial cronológico de correcciones desde `audit_logs`.
    - Separación de pruebas unitarias por regla, pruebas E2E para historial e inglés, y pruebas de integración en PostgreSQL para concurrencia `FOR UPDATE`, disparo real de trigger `P0001` → `409` y proyección `M3`.
    - Restauración de `PER-008` en `specs/requirements.md`, restauración de líneas 1–27 en `specs/decisions/spec-discrepancies.md`, ajuste de alcance en `specs/features/academic-tracking/spec.md` y regeneración de `docs/openapi.json`.
  - **Motivo:** resolver los bloqueantes, reglas de negocio pendientes, deuda de diseño limpio, cobertura de pruebas y observaciones documentales señaladas en la revisión del PR #65.
