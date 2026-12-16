# Especificación del motor de seguimiento académico

Fuente: Diseño funcional v1.0 (secciones 4.4, 11, 12, F4 y F5) y especificación técnica del motor de seguimiento alineada con la arquitectura multi-tenant del repositorio (`ADR-004`).

## Modelo de datos (esquema por IES en `prisma/tenant/schema.prisma`, sin cambios)

- `tracking_records`: ficha por `(beneficiary_id, period_id)` con `version_id`, `estimated_grade`, `final_grade`, `normalized_grade`, `academic_status` (`PASSED`, `FAILED`, `AT_RISK`), `attendance_pct`, `failed_subjects`, `merits`, `observations`, `recommendations`, `return_comment`, `status` (`OPEN`, `CLOSURE_REQUESTED`, `CORRECTION_PENDING`, `CLOSED`) y `closed_at`.
- `cutoff_grades`: notas por `(tracking_record_id, component_id)` con `grade`, `cumulative_grade`, `progress_pct`, `graded_on`, `not_graded`, `not_graded_reason`, `notes`, `status` (`DRAFT`, `SUBMITTED`) y `correction_reason`.
- `english_records`: registro condicional de inglés (`applies`, `grade`, `passed`, `language_level`).
- Las vistas consolidadas `public.v_tracking_records`, `public.v_cutoff_grades` y `public.v_english_records` permiten consultas paginadas globales.

## Requisitos y reglas de negocio

- **Periodo abierto y estado editable:** antes de crear fichas, registrar cortes, corregir cortes, actualizar métricas o solicitar cierre se consulta `PeriodIesService.canWriteGrades` y que el estado de la ficha sea `OPEN` o `CORRECTION_PENDING` (`409` si no).
- **Resolución del modelo vigente:** hereda la versión `PUBLISHED` vigente en `public.ies_grading_models` para `(iesId, programId, periodId)`, priorizando ajuste por programa y con respaldo en la asignación general de la IES.
- **Sin datos calculados en entrada:** los esquemas Zod (`z.strictObject`) rechazan `estimatedGrade`, `finalGrade`, `normalizedGrade`, `academicStatus` y cualquier campo desconocido (`400`).
- **Cálculo en servidor (`GradeCalculator`):** soporta M1 (`WEIGHTED`), M2 (`CUMULATIVE`), M3 (`PROGRESS` con `projectProgress`), M4 (`DIRECT`) y `AVERAGE` (`SIMPLE`/`WEIGHTED`), políticas `EXCLUDE`/`ZERO` para `notGraded`, normalización `0–100` y cálculo de `academicStatus` (`PASSED`, `AT_RISK`, `FAILED`).
- **Validación de escala, fecha y orden:** `scaleMin <= grade <= scaleMax`, `gradedOn` dentro del periodo en hora de Colombia (`America/Bogota`), orden estricto de cortes en modelos `CUTOFFS` y `progressPct` estrictamente creciente en `PROGRESS` (`0 < progressPct <= 100`).
- **Corrección de cortes `SUBMITTED`:** un corte `SUBMITTED` queda bloqueado en `POST` (`409`); solo se corrige con `PATCH` y `correctionReason` obligatorio (distinto del motivo anterior), reabriendo `SUBMITTED -> DRAFT -> SUBMITTED` en transacción para cumplir `bdv_cutoff_grade_valid`, recalculando notas y registrando en `AuditLogger`.
- **Observaciones obligatorias y alertas de calidad:** si `academicStatus` resulta `AT_RISK` o `FAILED`, se exigen `observations` no vacías para enviar el corte (`submit: true`) y al solicitar/aprobar cierre. Si la nota cae más del 20 % de la escala respecto al corte anterior (> 1.0 en escala 0–5), no bloquea el guardado y retorna `SHARP_GRADE_DROP` en `warnings`.
- **Inglés condicional:** `englishRecord` solo se acepta cuando el modelo configura `englishMode = EXTRACURRICULAR` (`400` en otro caso).
- **Máquina de estados:** `OPEN` / `CORRECTION_PENDING` → `CLOSURE_REQUESTED` (`request-closure`) → `CLOSED` (`close`) o `CORRECTION_PENDING` (`return-for-correction`, con `reason` obligatorio en `returnComment`). Toda transición registra bitácora y publica eventos.
- **Generación automática al abrir periodo:** `TrackingEventsListener` escucha `academic-period.opened` y crea fichas vacías en lote (`createMany` con `skipDuplicates: true`) para los beneficiarios `ACTIVE`.
- **Puerto de riesgo:** `RiskEvaluator` se invoca en cada cálculo o transición (adaptador `PendingRiskEvaluator` por defecto hasta implementar el módulo de riesgo de la Fase 8).

## Permisos y alcance

- Crear/editar fichas, cortes, métricas y solicitar cierre: `tracking-record:create` (`IES_OPERATOR`, dentro de su IES; `404` fuera del alcance).
- Aprobar cierre o devolver para corrección: `tracking-record:review` (`ADMIN`).
- Consultar ficha y consolidado: `tracking-record:create`, `tracking-record:review` o `reports:view`, filtrado por `ScopeService` (global, IES o propio estudiante).
