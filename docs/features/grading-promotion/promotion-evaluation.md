# Evaluación de promoción y ajuste manual

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- **UC:** UC-088, UC-089, UC-090, UC-097
- **Dominio:** grading-promotion
- **Estado:** Implementado (limitaciones F-GRP-002, 003, 011, 013, 015).

## Objetivo

Clasificar antes de promover a cada beneficiario activo de un periodo cerrado (`ELIGIBLE`, `NOT_ELIGIBLE`, `REQUIRES_DECISION`), consultar el resultado y permitir un ajuste motivado.

## Actores

`ADMIN` e `IES_OPERATOR` (evalúan y ajustan); `SUPERVISOR` consulta; sistema (cierre de periodo).

## Precondiciones

Periodo cerrado globalmente o para la IES; esquema tenant con `promotion_evaluations`.

## Disparador

`POST /promotion-evaluations`; eventos `academic-period.closed` y `period-ies.closed`.

## Ruta feliz

1. `POST /api/v1/promotion-evaluations`; autenticación, `promotion:run`, CSRF, Zod.
2. Se carga el periodo (404) y las IES objetivo: operador, la suya (404 si pide otra); global, la pedida o todas con esquema.
3. Con IES concreta se exige cierre (409). Sin ella se evalúan solo las cerradas; 409 si ninguna.
4. Se leen reglas globales (`versionId` nulo) y, por IES, beneficiarios `ACTIVE`, su seguimiento del periodo, programa, autorreportes enviados y reglas de las versiones usadas.
5. Una transacción por IES: omitir ya promovidos; calcular; bloquear/actualizar o crear la evaluación; auditar `CREATE`/`UPDATE`.
6. Se vuelve a leer la vista consolidada y se calculan los contadores sobre lo leído.
7. 200 con contadores y evaluaciones.

### Algoritmo de clasificación

1. Seguimiento ausente o no `CLOSED` → `NOT_ELIGIBLE`.
2. Reglas del modelo de la versión; si no hay, reglas globales.
3. Sin reglas: `PASSED` → `ELIGIBLE`, `AT_RISK` → `REQUIRES_DECISION`, resto → `NOT_ELIGIBLE`.
4. Con reglas: falla bloqueante → `NOT_ELIGIBLE`; falla informativa o `AT_RISK` → `REQUIRES_DECISION`; resto → `ELIGIBLE`. Un estado `FAILED` no se considera aquí (F-GRP-002).

Indicadores admitidos (camelCase o snake_case): `finalGrade`, `normalizedGrade`, `failedSubjects`, `attendancePct`, `englishPassed` (1/0), `selfReportSubmitted` (1/0). Un indicador desconocido o sin dato cuenta como regla no cumplida. `selfReportSubmitted` es cierto con cualquier autorreporte del periodo.

## Flujos alternativos

- **Reevaluación:** idempotente; si hubo ajuste manual, se conserva `effectiveClassification`.
- **Cierre de periodo (UC-097):** el listener lanza la evaluación sin bloquear; los errores solo se registran en log; no hay cola ni reintento.
- **Consulta:** filtros `iesId`, `periodId`, `programId`, `beneficiaryId`, `classification` (efectiva), `exceptionStatus`, `pendingExecutionOnly`, `search`. Operador limitado a su IES (otra IES → lista vacía); estudiante → lista vacía y 404 en detalle.
- **Ajuste:** bloquea la evaluación, rechaza si ya hay promoción o si el cálculo fue `NOT_ELIGIBLE` y se pide otra clasificación, actualiza y audita con motivo.

## Flujos de excepción

| HTTP | Mensaje                                                                         | Condición                                                                        | Origen                                                                                                          |
| ---- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 400  | errores Zod                                                                     | cuerpo/query                                                                     | schemas                                                                                                         |
| 403  | —                                                                               | sin `promotion:run` (supervisor, estudiante)                                     | guard                                                                                                           |
| 404  | `Not Found`                                                                     | IES ajena o estudiante                                                           | [`promotion-context.service.ts`](../../../app/src/modules/promotions/services/promotion-context.service.ts#L94) |
| 404  | `IES "{id}" does not exist or has no tenant schema.`                            | IES sin esquema                                                                  | `:114`                                                                                                          |
| 404  | `Promotion evaluation "{id}" does not exist.`                                   | id desconocido                                                                   | `:133`                                                                                                          |
| 409  | `Academic period "{code}" must be CLOSED for the IES before running promotion.` | no cerrado                                                                       | [`promotion-evaluator.rules.ts`](../../../app/src/modules/promotions/rules/promotion-evaluator.rules.ts#L312)   |
| 409  | `Cannot adjust classification because promotion has already been executed…`     | ya ejecutada                                                                     | `:322`                                                                                                          |
| 409  | `An ineligible student requires an approved promotion exception.`               | ajuste de no elegible                                                            | `promotion-evaluations.service.ts:134`                                                                          |
| 409  | mensaje de la regla de BD                                                       | CHECK o disparador                                                               | `database-rule-conflict.ts`                                                                                     |
| 500  | —                                                                               | dos evaluaciones simultáneas del mismo beneficiario nuevo (F-GRP-014, potencial) | `prisma-promotion.dao.ts:178`                                                                                   |

## Postcondiciones

Una fila por `(beneficiario, periodo)` en `promotion_evaluations`, auditada.

## Contrato de API

Cabeceras y errores: ver [catálogo](grading-model-catalog.md#contrato-de-api).

### POST /api/v1/promotion-evaluations

Cuerpo estricto: `periodId` (obligatorio), `iesId?`, `beneficiaryIds?` (1–200). 200: `periodId, iesId|null, evaluatedCount, skippedExecutedCount, eligibleCount, notEligibleCount, requiresDecisionCount, evaluations[]`. Códigos 200/400/401/403/404/409.

```json
{ "periodId": "00000000-0000-4000-8000-000000000010" }
```

```json
{
  "periodId": "00000000-0000-4000-8000-000000000010",
  "iesId": "00000000-0000-4000-8000-000000000030",
  "evaluatedCount": 0,
  "skippedExecutedCount": 0,
  "eligibleCount": 0,
  "notEligibleCount": 0,
  "requiresDecisionCount": 0,
  "evaluations": []
}
```

**Elemento de evaluación:** `id, iesId, iesName, beneficiaryId, beneficiaryName, documentNumber, beneficiaryStatus, programId, programName, periodId, periodCode, trackingRecordId, trackingStatus, currentSemester, programDurationSemesters, willGraduateIfPromoted, finalGrade, normalizedGrade, academicStatus, failedSubjects, attendancePct, englishPassed, selfReportSubmitted, computedClassification, effectiveClassification, evaluatedRules[{ruleId,indicator,operator,expectedValue,actualValue,blocking,passed,source,message?}], manualAdjustmentReason, adjustedById, adjustedByName, adjustedAt, evaluatedAt, updatedAt, exceptionRequest|null, promotion|null`.

### GET /api/v1/promotion-evaluations

Permiso: cualquiera de `promotion:run`, `promotion:approve-exception`, `reports:view`. Query: `page`, `limit` (≤100), filtros citados (`pendingExecutionOnly` = `"true"|"false"`, `search` 1–150). 200 `{data, meta}`; 400/401/403.

### GET /api/v1/promotion-evaluations/{id}

Mismos permisos. 200 elemento; 404.

### PATCH /api/v1/promotion-evaluations/{id}/adjustment

Permiso `promotion:run`. Cuerpo: `classification` (`ELIGIBLE|NOT_ELIGIBLE|REQUIRES_DECISION`), `reason` (1–500). 200 elemento; 400/401/403/404/409.

```json
{ "classification": "ELIGIBLE", "reason": "Soporte académico verificado" }
```

## Reglas de negocio

- **BR-GRP-024** Periodo cerrado global o para la IES (`promotion-context.service.ts:185`).
- **BR-GRP-025** Solo beneficiarios `ACTIVE` (`prisma-promotion.dao.ts:93`).
- **BR-GRP-026** Seguimiento `CLOSED` obligatorio (`promotion-evaluator.rules.ts:241`).
- **BR-GRP-027** Reglas del modelo sustituyen a las globales (`:263`).
- **BR-GRP-028** Sin reglas decide `academicStatus` (`:165`).
- **BR-GRP-029** Bloqueante → no elegible; informativa o `AT_RISK` → decisión (`:274`).
- **BR-GRP-030** Los ya promovidos no se reevalúan (`promotion-evaluations.service.ts:220`).
- **BR-GRP-031** La reevaluación conserva el ajuste manual (`prisma-promotion.dao.ts:207`).
- **BR-GRP-032** Ajuste con motivo y solo antes de ejecutar (`promotion-evaluator.rules.ts:318`).
- **BR-GRP-033** Un no elegible calculado no se ajusta: requiere excepción (`promotion-evaluations.service.ts:129`).
- **BR-GRP-046** El cierre de periodo genera evaluaciones en segundo plano ([`promotion-events.listener.ts`](../../../app/src/modules/promotions/listeners/promotion-events.listener.ts)).

## Componentes involucrados

`PromotionsController`, `PromotionEvaluationsService`, `PromotionContextService`, `PromotionEventsListener`, `PrismaPromotionDao` ([`promotions.module.ts`](../../../app/src/modules/promotions/promotions.module.ts#L40), persistencia real), `GradingModelsService`, `SelfReportCompletionService`.

## Seguridad

JWT + sesión, permiso, alcance por IES. La evaluación expone nombre y documento (dato personal) a roles de gestión. Fuera de alcance responde 404, pero el mensaje difiere del de inexistencia (F-GRP-009). Auditoría por registro con `studentId` e `iesId`. Sin límite específico pese a ser una operación masiva.

## Persistencia

Tenant: `promotion_evaluations` (único `(beneficiary_id, period_id)` y `tracking_record_id`; CHECK que exige motivo si la efectiva difiere), lectura de `beneficiaries`, `tracking_records`, `english_records`, `self_reports`, `promotions`, `promotion_exceptions`. Público: `programs`, `academic_periods`, reglas, `audit_logs`. Transacción por IES: un fallo deja confirmadas las IES anteriores. Las consultas consolidadas unen todos los esquemas con `UNION ALL`.

## Diagramas

```mermaid
flowchart LR
  A["Administrador"] --> E["UC-088 Evaluar"]
  O["Operador IES"] --> E
  A --> L["UC-089 Consultar"]
  O --> L
  S["Supervisor"] --> L
  O --> J["UC-090 Ajustar"]
  A --> J
  Y["Sistema"] --> B["UC-097 Evaluar al cerrar"]
```

```mermaid
sequenceDiagram
  participant O as Operador
  participant S as EvaluationsService
  participant D as PostgreSQL
  O->>S: POST /promotion-evaluations
  S->>D: periodo, IES y cierre
  S->>D: candidatos, autorreportes y reglas
  loop por beneficiario en transacción de la IES
    S->>S: evaluatePromotionRules
    S->>D: upsert y auditoría
  end
  S->>D: lectura consolidada
  S-->>O: 200
```

```mermaid
flowchart TD
  T{"Seguimiento CLOSED"} -- No --> N["NOT_ELIGIBLE"]
  T -- Sí --> R{"Hay reglas"}
  R -- No --> F["Según academicStatus"]
  R -- Sí --> B{"Falla bloqueante"}
  B -- Sí --> N
  B -- No --> I{"Falla informativa o AT_RISK"}
  I -- Sí --> D["REQUIRES_DECISION"]
  I -- No --> E["ELIGIBLE"]
```

## Pruebas

- Existentes: [`promotion-evaluator.rules.spec.ts`](../../../app/src/modules/promotions/rules/promotion-evaluator.rules.spec.ts) (algoritmo y guardas), [`promotions.service.spec.ts`](../../../app/src/modules/promotions/services/promotions.service.spec.ts) (listener, evaluación), [`promotions.e2e-spec.ts`](../../../app/test/promotions.e2e-spec.ts) (409, 403, 404, ajuste; DAO en memoria), [`promotions.integration-spec.ts`](../../../app/test/promotions.integration-spec.ts) (evaluación al cerrar en PostgreSQL), [`promotion.mapper.spec.ts`](../../../app/src/modules/promotions/mapper/promotion.mapper.spec.ts).
- No cubiertos: `FAILED` con reglas; indicador desconocido; reevaluación con ajuste; más de 100 evaluaciones; concurrencia; fallo del listener.
- Recomendados: los anteriores.

## Trazabilidad

| Comportamiento | Archivo                                                                                                                  | Clase o función           | Evidencia           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------- | ------------------- |
| Orquestación   | [`promotion-evaluations.service.ts`](../../../app/src/modules/promotions/services/promotion-evaluations.service.ts#L174) | `runEvaluationForIesList` | transacción por IES |
| Clasificación  | [`promotion-evaluator.rules.ts`](../../../app/src/modules/promotions/rules/promotion-evaluator.rules.ts#L234)            | `evaluatePromotionRules`  | orden de evaluación |
| Ajuste         | [`promotion-evaluations.service.ts`](../../../app/src/modules/promotions/services/promotion-evaluations.service.ts#L100) | `adjustManually`          | bloqueo y auditoría |
| Eventos        | [`promotion-events.listener.ts`](../../../app/src/modules/promotions/listeners/promotion-events.listener.ts)             | `onModuleInit`            | suscripciones       |
