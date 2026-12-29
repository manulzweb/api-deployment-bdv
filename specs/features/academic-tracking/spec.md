# Especificación del motor de seguimiento académico (HU-08)

Fuente: Diseño funcional v1.0 (secciones 4.4, 11, 12, F4 y F5) y especificación técnica del motor de seguimiento alineada con la arquitectura multi-tenant del repositorio (`ADR-004`).

## Modelo de datos (esquema por IES en `prisma/tenant/schema.prisma`, sin cambios)

- `tracking_records`: ficha por `(beneficiary_id, period_id)` con `version_id`, `estimated_grade`, `final_grade`, `normalized_grade`, `academic_status` (`PASSED`, `FAILED`, `AT_RISK`; `NULL` mostrado como `IN_PROGRESS` en la API), `attendance_pct`, `failed_subjects`, `merits`, `observations`, `recommendations`, `return_comment`, `status` (`OPEN`, `CLOSURE_REQUESTED`, `CORRECTION_PENDING`, `CLOSED`) y `closed_at`.
- `cutoff_grades`: notas por `(tracking_record_id, component_id)` con `grade`, `cumulative_grade`, `progress_pct`, `graded_on`, `not_graded`, `not_graded_reason`, `notes`, `status` (`DRAFT`, `SUBMITTED`) y `correction_reason`.
- `english_records`: registro condicional de inglés (`applies`, `grade`, `passed`, `language_level`).
- Las vistas consolidadas `public.v_tracking_records`, `public.v_cutoff_grades` y `public.v_english_records` permiten consultas paginadas globales.

## Requisitos y reglas de negocio

- **Periodo abierto y estado editable:** antes de crear fichas, registrar cortes, corregir cortes, actualizar métricas o solicitar cierre se consulta `PeriodIesService.canWriteGrades` y que el estado de la ficha sea `OPEN` o `CORRECTION_PENDING` (`409` si no).
- **Lectura vs creación explícita:** `GET /beneficiaries/:beneficiaryId/tracking-records/:periodId` solo consulta (`404` si no existe); la creación manual es exclusivamente vía `POST /tracking-records` (`201` + `Location`) para beneficiarios `ACTIVE`.
- **Concurrencia y triggers:** cada mutación retiene el periodo y su configuración por IES con `FOR SHARE` (`409` si se cerró mientras tanto), bloquea la ficha con `SELECT … FOR UPDATE` al abrir la transacción y revalida el estado/cortes dentro de la transacción; `conflictOnDatabaseRule` convierte `P0001` y `23514` en `409`.
- **Resolución del modelo vigente:** hereda la versión `PUBLISHED` vigente en `public.ies_grading_models` para `(iesId, programId, periodId)` mediante el helper compartido `pickEffectiveVersionId` (priorizando ajuste por programa).
- **Sin datos calculados en entrada:** los esquemas Zod (`z.strictObject`) rechazan `estimatedGrade`, `finalGrade`, `normalizedGrade`, `academicStatus` y `englishRecord.passed` (`400`).
- **Cálculo en servidor (`GradeCalculator` con `Decimal`):**
  - Los borradores (`DRAFT`) nunca participan en `estimatedGrade`, `finalGrade` ni `academicStatus`.
  - `finalGrade` (`NF`) se calcula únicamente cuando todos los componentes del modelo están `SUBMITTED`; con cortes ponderados (`WEIGHTED`), `NF` divide por el peso total configurado (`100`), excluyendo del denominador solo cortes explícitamente marcados `notGraded` bajo política `EXCLUDE`.
  - Sin redondeo: el estado académico se decide con la nota exacta (3.99 con mínima 4.0 reprueba). Las notas que se guardan y devuelven se truncan, nunca se redondean, a los 2 decimales de las columnas `Decimal(5,2)`.
  - Estado académico (§4.4): con `NF`, `PASSED` si `NF >= passingGrade` y asignaturas perdidas `<= maxFailedSubjects`, si no `FAILED`; sin `NF`, `AT_RISK` si `NE < (riskThreshold ?? passingGrade)`, baja asistencia o exceso de pérdidas, y `null` (`IN_PROGRESS`) en caso contrario.
  - En `M2`/`M3` (`CUMULATIVE`/`PROGRESS`) bajo política `ZERO`, un corte `notGraded` conserva la última nota acumulada válida y solo retorna `0` si todos los cortes cargados carecen de nota.
  - En `M3` (`PROGRESS`), `cumulativeGrade` representa puntos acumulados en el avance: `NE` proyecta con `cumulativeGrade ÷ (progressPct ÷ 100)` rechazando con `400` si la proyección supera `scaleMax` (sin recortar en silencio), y `NF` nunca proyecta.
- **Validación de escala, precisión, fecha y orden:** `scaleMin <= grade <= scaleMax`, decimales `<= version.decimals`, `gradedOn` dentro del periodo en hora de Colombia (`America/Bogota`), orden estricto de cortes en `CUTOFFS` y `progressPct` estrictamente creciente en `PROGRESS` (`0 < progressPct <= 100`).
- **Métricas e inglés condicional según modelo:** `attendancePct`, `failedSubjects` y `merits` se rechazan con `400` cuando el modelo tiene `tracks* = false`; `englishRecord` solo se acepta con `englishMode = EXTRACURRICULAR`, admite escala numérica propia (`>= 0`) y `passed` se calcula siempre en servidor (`grade >= englishPassingGrade`).
- **Corrección e historial de cortes (`F4 #7`, §13):** un corte `SUBMITTED` queda bloqueado en `POST` (`409`); solo se corrige con `PATCH` y `correctionReason` obligatorio (distinto del motivo anterior), audita en `AuditLogger` y expone historial cronológico en `GET /tracking-records/:id/cutoff-grades/:cutoffId/history`.
- **Observaciones obligatorias y alertas de calidad:** si `academicStatus` resulta `AT_RISK` o `FAILED`, se exigen `observations` no vacías al enviar (`submit: true`), corregir o solicitar/aprobar cierre. Si en `CUTOFFS` la nota enviada cae más del 20 % de la escala respecto al corte `SUBMITTED` anterior, retorna `TrackingWarningCode.SHARP_GRADE_DROP`.
- **Máquina de estados:** `OPEN` / `CORRECTION_PENDING` → `CLOSURE_REQUESTED` (`request-closure`) → `CLOSED` (`close`) o `CORRECTION_PENDING` (`return-for-correction`, con `reason` obligatorio). Para solicitar o aprobar el cierre cuando el modelo usa `englishMode = EXTRACURRICULAR`, el registro de inglés debe estar diligenciado (marcado `applies = false` o con nota evaluada).
- Para solicitar o aprobar el cierre, cada corte, incluido el opcional, debe tener una nota enviada o una decisión explícita de «sin calificar» con motivo. La nota final y la normalizada deben existir. Cero es válido. La ausencia de cualquiera de las dos responde 409.
- Para M2 se admite un porcentaje de avance opcional y creciente. Se conserva el acumulado sin proyección. Para M3 el avance sigue siendo obligatorio al enviar.
- **Generación automática al abrir periodo:** `TrackingEventsListener` procesa en segundo plano (`academic-period.opened`) sin bloquear la apertura, verifica `PeriodIesService.canWriteGrades` por IES, reutiliza `pickEffectiveVersionId`, inserta con `createManyAndReturn` (`skipDuplicates: true`) y registra `AuditAction.CREATE` por cada ficha creada.

## Alcance acotado a otras historias del MVP

- **Nivel de riesgo al cerrar (`F5 #2`)**. El [motor de riesgo](../risk/spec.md) evalúa la ficha por medio de `RiskEvaluator`. Los cambios de métricas y cortes también actualizan el semáforo.
- **Cambio de versión con periodo abierto (`§4.6`):** la regeneración o migración de fichas al cambiar asignaciones con periodo abierto se coordina con el versionado de modelos en **BDV-004**.
- **Adjuntar soporte oficial (`F4 #6`):** la carga y almacenamiento de archivos sobre la tabla `evidences` corresponde al módulo transversal de evidencias.
- **Exportación institucional XLSX (`F4 #9`, §14.2):** pendiente en el bloque de exportaciones institucionales (requiere librería y plantilla oficial de exportación).

## Permisos y alcance

- Crear/editar fichas, cortes, métricas y solicitar cierre: `tracking-record:create` (`IES_OPERATOR`, dentro de su IES; `404` fuera del alcance).
- Aprobar cierre o devolver para corrección: `tracking-record:review` (`ADMIN`).
- Consultar ficha, historial de cortes y consolidado: `tracking-record:create`, `tracking-record:review` o `reports:view`, filtrado por `ScopeService`.
