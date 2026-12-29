# Especificación del módulo de promoción estudiantil (HU-09 / BDV-011)

Fuente: Diseño funcional v1.0 (secciones 4.5, 6 F6, 11, 13, 14.2) y análisis integral actualizado de BDV-011.

## Modelo de datos

- `promotions` (tabla existente en esquema por IES, reflejada en la vista consolidada `public.v_promotions`): resultado definitivo por `(beneficiary_id, period_id)` con `previous_semester`, `new_semester`, `result` (`PROMOTED`, `NOT_PROMOTED`, `EXCEPTION_APPROVED`), `evaluated_rules` (JSONB), `notes`, `registered_by_id` y `approved_by_id`.
- `promotion_evaluations` (nueva tabla por IES): propuesta pre-ejecución generada al evaluar reglas de promoción con `computed_classification`, `effective_classification` (`ELIGIBLE`, `NOT_ELIGIBLE`, `REQUIRES_DECISION`), `current_semester`, `program_duration_semesters`, `evaluated_rules`, `manual_adjustment_reason`, `adjusted_by_id` y `adjusted_at`.
- `promotion_exceptions` (nueva tabla por IES): solicitud de excepción vinculada a una evaluación (`PENDING`, `APPROVED`, `REJECTED`), con `reason`, `requested_by_id`, `reviewed_by_id`, `reviewed_at` y `review_comment`.

## Reglas de negocio y ciclo de vida

- **Periodo o IES cerrado obligatorio:** evaluar y ejecutar promociones exige que el periodo esté en `CLOSED` o que la IES haya sido cerrada para ese periodo (`PeriodIesService.isClosedForIes`); de lo contrario responde `409`.
- **Automatización al cerrar:** `PromotionEventsListener` escucha `academic-period.closed` y `period-ies.closed` y ejecuta la evaluación en segundo plano sin bloquear el cierre.
- **Prioridad y precisión de reglas (`evaluatePromotionRules`):**
  1. La ficha de seguimiento del periodo debe estar en estado `CLOSED`; en caso contrario clasifica `NOT_ELIGIBLE`.
  2. Se evalúan las reglas de la versión del modelo de calificación (`model.promotionRules`) y, si no tiene, las reglas globales activas (`public.promotion_rules` con `version_id IS NULL`), comparando valores numéricos con `Prisma.Decimal`. Los nombres legados en `snake_case` y actuales en `camelCase` se normalizan de forma uniforme.
  3. Un `academicStatus = FAILED` clasifica siempre `NOT_ELIGIBLE`, aunque se cumplan todas las reglas. Cualquier regla bloqueante incumplida clasifica `NOT_ELIGIBLE`; el incumplimiento de una regla informativa o un `academicStatus = AT_RISK` clasifica `REQUIRES_DECISION`. Si no existen reglas en modelo ni globales, se usa respaldo por `academicStatus` (`PASSED` → `ELIGIBLE`, `AT_RISK` → `REQUIRES_DECISION`, `FAILED` → `NOT_ELIGIBLE`).
- **Ajuste manual pre-ejecución (`PATCH /promotion-evaluations/:id/adjustment`):** permite ajustar `effectiveClassification` antes de ejecutar la promoción exigiendo `reason` obligatorio y auditado; nunca sobrescribe evaluaciones ya ejecutadas. Un ajuste manual no puede habilitar la promoción de un estudiante clasificado originalmente como no elegible. Se necesita una excepción aprobada por administración. La re-evaluación idempotente conserva ajustes manuales previos.
- **Excepciones (`POST /promotion-exceptions` + aprobación `ADMIN`):** solo beneficiarios no `ELIGIBLE` sin promoción ejecutada pueden solicitar excepción (`PENDING`, única por periodo). Únicamente el rol `ADMIN` (`promotion:approve-exception`) puede aprobar o rechazar; rechazar exige `reason` obligatorio. La revisión bloquea primero la evaluación, como la ejecución: no se resuelve una excepción mientras se promueve al estudiante (`409`).
- **Ejecución individual y masiva (`POST /promotions/execute`):**
  - Revisa a todos los estudiantes antes de escribir y guarda en grupos, con una transacción por grupo; volver a ejecutar continúa con quienes faltan.
  - Quien no tiene la ficha `CLOSED`, ni decisión explícita ni excepción aprobada, queda fuera (`skippedPendingTrackingCount`); nunca se registra como `NOT_PROMOTED` por eso.
  - Quien tiene una excepción `PENDING` y no lleva decisión explícita queda fuera (`skippedPendingExceptionCount`); pedido individualmente responde `409`.
  - Bloquea con `409` evaluaciones en `REQUIRES_DECISION` sin decisión explícita ni excepción aprobada, así como re-ejecuciones sobre un beneficiario ya promovido en el periodo cuando se solicita explícitamente.
  - Repetir una ejecución masiva omite a los ya promovidos; responde `409` si la decisión enviada contradice el resultado guardado, o si el estado, el semestre, el programa o los datos de la ficha que usan las reglas cambiaron después de evaluar: hay que evaluar de nuevo. Se comprueba antes de escribir y otra vez dentro de cada transacción, que mantiene el periodo cerrado (`FOR SHARE`) hasta terminar.
  - Si el beneficiario `ACTIVE` es promovido (`PROMOTED` o `EXCEPTION_APPROVED`) y `currentSemester < programDurationSemesters`, avanza a `currentSemester + 1` vía `BeneficiaryPromotionService.advanceSemester`.
  - Si `currentSemester >= programDurationSemesters`, conserva `newSemester = previousSemester` y transiciona el beneficiario a `GRADUATED` con causa `GRADUATION` vía `BeneficiaryPromotionService.graduate` con fecha calendario de Colombia (`todayColombiaCalendarDate`).
  - Genera de inmediato la ficha del siguiente periodo (`TrackingRecordsService.createForPromotion`) únicamente cuando el beneficiario permanece `ACTIVE` (no graduado) y existe un periodo siguiente `OPEN` escribible para la IES (explícito con `targetPeriodId` o detectado automáticamente); en otro caso `TrackingEventsListener` la crea al abrir el siguiente periodo.
  - Recalcula el riesgo en la misma transacción con `PromotionRiskEvaluator` y registra auditoría en `audit_logs` con `AuditAction.PROMOTION`.

## Permisos y alcance

- Evaluar, ajustar manualmente, solicitar excepciones y ejecutar promoción: `promotion:run` (`ADMIN` e `IES_OPERATOR`, restringido a su IES; `404` fuera del alcance).
- Aprobar o rechazar excepciones: `promotion:approve-exception` (solo `ADMIN`).
- Consultar evaluaciones y excepciones: `promotion:run`, `promotion:approve-exception` o `reports:view` (roles institucionales; `STUDENT` recibe lista vacía/`404`).
- Consultar historial ejecutado (`/promotions`): institucionales dentro de su alcance y `STUDENT` únicamente su propio historial.

## Plan de mejora por no promoción (F6, paso 5)

Cada resultado `NOT_PROMOTED` abre una alerta institucional y una tarea de mejora por estudiante, semestre y periodo en la misma transacción. La tarea se asigna inicialmente a quien ejecutó el proceso y propone revisar requisitos, acordar acciones correctivas y reevaluar el avance. La bitácora de promoción conserva las referencias. El identificador de la promoción une los tres registros en la IES y previene duplicados.

`GET /promotions/:id/improvement-plan` permite consultar el plan bajo el mismo alcance del historial de promociones. Si no existe o está fuera de alcance responde 404. La alerta queda registrada para seguimiento institucional. El envío externo de notificaciones se gestiona por separado.

Si el periodo siguiente se abrió antes de la promoción y la ficha sigue `OPEN`, la promoción le pone el semestre nuevo y lo registra en la bitácora.
