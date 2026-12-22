# Ejecución de promociones e historial

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- **UC:** UC-094, UC-095
- **Dominio:** grading-promotion
- **Estado:** Implementado (limitaciones F-GRP-004, 010, 011, 013, 020).

## Objetivo

Aplicar el resultado de la evaluación (avance de semestre, graduación o no promoción), crear el seguimiento del periodo siguiente y consultar el historial.

## Actores

Ejecutan `ADMIN` e `IES_OPERATOR`; consultan además `SUPERVISOR` y el `STUDENT` (solo lo suyo).

## Precondiciones

Periodo cerrado; cada candidato evaluado; los `REQUIRES_DECISION` con decisión, ajuste o excepción aprobada.

## Disparador

`POST /promotions/execute`; `GET /promotions[/{id}]`.

## Ruta feliz

1. Autenticación, `promotion:run`, CSRF, Zod; decisiones sin beneficiarios repetidos.
2. Periodo, IES objetivo y cierre (igual que la [evaluación](promotion-evaluation.md)).
3. Candidatos `ACTIVE`; si se enviaron `beneficiaryIds` y falta alguno, 404.
4. Periodo destino por IES: el explícito (distinto, `OPEN` y escribible) o el primer `OPEN` escribible con inicio ≥ el evaluado (entre los primeros 20 abiertos); puede no haber ninguno.
5. Una transacción por IES; por candidato: omitir o rechazar si ya promovido; bloquear evaluación; leer excepción; resolver resultado; insertar `promotions`.
6. `NOT_PROMOTED`: alerta y tarea de [plan de mejora](improvement-plan.md) con el `id` de la promoción.
7. Graduación → `GRADUATED` con causa `GRADUATION` y fecha de Colombia; avance → `currentSemester + 1`.
8. No graduado con destino: crear (o alinear el semestre de) el seguimiento; sin modelo asignado se omite en destino implícito y falla en explícito.
9. Recalcular el riesgo del periodo cerrado y auditar `PROMOTION`.
10. 200 con contadores y promociones creadas.

### Resolución del resultado

| Condición                                                                                                | Resultado                         |
| -------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Calculada `NOT_ELIGIBLE`, efectiva distinta, sin excepción aprobada y decisión distinta de `NOT_PROMOTE` | 409                               |
| Excepción `APPROVED` y decisión distinta de `NOT_PROMOTE`                                                | `EXCEPTION_APPROVED` (avanza)     |
| Excepción `APPROVED` + `NOT_PROMOTE`                                                                     | `NOT_PROMOTED`                    |
| `PROMOTE` con efectiva `NOT_ELIGIBLE`                                                                    | 409                               |
| `PROMOTE`                                                                                                | `PROMOTED`                        |
| `NOT_PROMOTE`                                                                                            | `NOT_PROMOTED`                    |
| Sin decisión: `ELIGIBLE` / `NOT_ELIGIBLE` / `REQUIRES_DECISION`                                          | `PROMOTED` / `NOT_PROMOTED` / 409 |

Último semestre (`currentSemester ≥ duración`) y promueve: gradúa sin subir semestre. El semestre usado es el guardado en la evaluación.

## Flujos alternativos

- Ya promovidos en ejecución masiva: se omiten (`skippedAlreadyPromotedCount`); con un único `beneficiaryIds` o con decisión para él: 409.
- Sin periodo destino: se promueve sin crear seguimiento.
- Historial: operador su IES; estudiante solo sus filas (filtro forzado).

## Flujos de excepción

| HTTP | Mensaje                                                                                           | Condición                               | Origen                               |
| ---- | ------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------ |
| 400  | errores Zod                                                                                       | cuerpo/query                            | schemas                              |
| 403  | —                                                                                                 | sin permiso                             | guard                                |
| 404  | `Active beneficiary "{id}" does not exist within scope for promotion execution.`                  | candidato ausente (incluye ya graduado) | `promotion-execution.service.ts:83`  |
| 404  | `Promotion "{id}" does not exist.` / `Not Found`                                                  | detalle inexistente o fuera de alcance  | `promotion-context.service.ts:162`   |
| 409  | `Duplicate decision entry for beneficiary "{id}".`                                                | decisiones repetidas                    | `promotion-execution.service.ts:356` |
| 409  | `Academic period "{code}" must be CLOSED…`                                                        | no cerrado                              | `promotion-evaluator.rules.ts:312`   |
| 409  | `Target period for next tracking records must differ…` / `…must be OPEN…` / `…is closed for IES…` | destino inválido                        | `promotion-context.service.ts:237`   |
| 409  | `Beneficiary "{nombre}" has not been evaluated for period "{code}" yet.`                          | sin evaluación                          | `promotion-execution.service.ts:151` |
| 409  | `Promotion requires an approved exception.`                                                       | evaluación obsoleta                     | `promotion-evaluator.rules.ts:413`   |
| 409  | `A NOT_ELIGIBLE beneficiary requires an APPROVED exception…`                                      | `PROMOTE` no permitido                  | `:433`                               |
| 409  | `…is classified as REQUIRES_DECISION and needs an explicit individual decision…`                  | masivo                                  | `:457`                               |
| 409  | `Promotion has already been executed for beneficiary…`                                            | duplicado                               | `promotion.dao.ts:131`               |
| 500  | `Consolidated promotion views are unavailable.`                                                   | falta `v_promotions`                    | `prisma-promotion.dao.ts:584`        |

Un error revierte la transacción de esa IES; las IES ya procesadas quedan confirmadas.

## Postcondiciones

Fila en `promotions`, beneficiario avanzado o graduado, seguimiento siguiente cuando procede, riesgo recalculado y auditoría.

## Contrato de API

Cabeceras y errores: ver [catálogo](grading-model-catalog.md#contrato-de-api).

### POST /api/v1/promotions/execute

Permiso `promotion:run`. Cuerpo estricto: `periodId`; `iesId?`; `targetPeriodId?`; `beneficiaryIds?` (1–200); `decisions?` (≤200 de `{beneficiaryId, decision: PROMOTE|NOT_PROMOTE, notes?}`); `notes?` (1–500). Códigos 200/400/401/403/404/409.

```json
{
  "periodId": "00000000-0000-4000-8000-000000000010",
  "decisions": [
    {
      "beneficiaryId": "00000000-0000-4000-8000-000000000070",
      "decision": "PROMOTE",
      "notes": "Aprobado por comité"
    }
  ]
}
```

```json
{
  "periodId": "00000000-0000-4000-8000-000000000010",
  "iesId": "00000000-0000-4000-8000-000000000030",
  "targetPeriodId": null,
  "executedCount": 0,
  "promotedCount": 0,
  "notPromotedCount": 0,
  "exceptionApprovedCount": 0,
  "graduatedCount": 0,
  "nextTrackingRecordsCreatedCount": 0,
  "skippedAlreadyPromotedCount": 0,
  "promotions": []
}
```

`targetPeriodId` solo repite el enviado, aunque se haya usado uno implícito.

### GET /api/v1/promotions

Permiso: `promotion:run`, `promotion:approve-exception` o `reports:view`. Query: `page, limit, iesId, periodId, programId, beneficiaryId, result, search`. 200 `{data, meta}`; 400/401/403.

### GET /api/v1/promotions/{id}

200: `id, iesId, iesName, beneficiaryId, beneficiaryName, documentNumber, beneficiaryStatus, programId, programName, periodId, periodCode, trackingRecordId, previousSemester, newSemester, result, graduated, evaluatedRules[], notes, registeredById, registeredByName, approvedById, approvedByName, createdAt`. 404. `graduated` se deriva del estado actual del beneficiario.

## Reglas de negocio

- **BR-GRP-037** Tabla de resolución (`promotion-evaluator.rules.ts:394`).
- **BR-GRP-038** Último semestre gradúa (`:401`, `:473`).
- **BR-GRP-039** Promovido +1; no promovido igual (`:463`).
- **BR-GRP-040** Una promoción por beneficiario y periodo (`promotion-execution.service.ts:129`; índice único).
- **BR-GRP-041** Destino explícito distinto, `OPEN` y no cerrado para la IES (`promotion-context.service.ts:237`).
- **BR-GRP-042** Seguimiento siguiente solo para no graduados (`promotion-execution.service.ts:226`).
- **BR-GRP-044** Cada promoción recalcula el riesgo (`promotions.module.ts:41`).
- **BR-GRP-045** El estudiante solo ve sus promociones (`promotion-context.service.ts:64`).

## Componentes involucrados

`PromotionExecutionService`, `PromotionContextService`, `PrismaPromotionDao`, `BeneficiariesService.graduateForPromotion/advanceSemesterForPromotion`, `TrackingRecordsService.createForPromotion`, `PromotionRiskEvaluator` (adaptador sobre `RiskEngine.recalculateClosed`).

## Seguridad

JWT + sesión, permiso, alcance (404). `registeredById` y `approvedById` salen del servidor. `NOT_PROMOTE` no exige motivo (F-GRP-021). Auditoría `PROMOTION` más la de beneficiario y seguimiento. Operación masiva sin límite específico ni tope de candidatos cuando se omite `beneficiaryIds`.

## Persistencia

Tenant: `promotions` (únicos `(beneficiary_id, period_id)` y `tracking_record_id`; CHECK de semestre y de excepción aprobada), `beneficiaries`, historial de estados, `tracking_records`, `alerts`, `tasks`, riesgo. Consultas por las vistas `public.v_promotions` y `v_beneficiaries`. Una transacción por IES; el bloqueo de la evaluación y el índice único evitan la doble ejecución.

## Diagramas

```mermaid
flowchart LR
  O["Operador IES"] --> E["UC-094 Ejecutar"]
  A["Administrador"] --> E
  O --> H["UC-095 Historial"]
  A --> H
  S["Supervisor"] --> H
  T["Estudiante"] --> H
```

```mermaid
sequenceDiagram
  participant U as Usuario
  participant S as ExecutionService
  participant D as Tenant
  participant R as RiskEngine
  U->>S: POST /promotions/execute
  S->>S: periodo, IES, candidatos, destino
  loop por candidato en transacción de la IES
    S->>D: bloquear evaluación y leer excepción
    S->>D: insertar promoción
    S->>D: semestre o graduación y seguimiento
    S->>R: recalcular riesgo
    S->>D: auditoría
  end
  S-->>U: 200
```

```mermaid
flowchart TD
  C["Candidato"] --> P{"Ya promovido"}
  P -- Sí --> K["Omitir o 409"]
  P -- No --> V{"Evaluado"}
  V -- No --> X["409"]
  V -- Sí --> R{"Resultado resoluble"}
  R -- No --> X
  R -- Sí --> M{"Promueve"}
  M -- No --> N["NOT_PROMOTED y plan de mejora"]
  M -- Sí --> F{"Último semestre"}
  F -- Sí --> G["Graduar"]
  F -- No --> A["Avanzar y crear seguimiento"]
```

## Pruebas

- Existentes: `promotion-evaluator.rules.spec.ts`, `promotions.service.spec.ts` (avance y graduación), `promotions.e2e-spec.ts` (masivo, duplicado, aislamiento del estudiante), `promotions.integration-spec.ts` (PostgreSQL), `promotion.mapper.spec.ts`.
- No cubiertos: destino anterior al periodo; fallo en la segunda IES; dos ejecuciones simultáneas; candidato sin seguimiento en masivo; `decisions` de no candidatos.
- Recomendados: los anteriores.

## Trazabilidad

| Comportamiento | Archivo                                                                                                             | Clase o función           | Evidencia           |
| -------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------- |
| Orquestación   | [`promotion-execution.service.ts`](../../../app/src/modules/promotions/services/promotion-execution.service.ts#L45) | `execute`                 | transacción por IES |
| Resultado      | [`promotion-evaluator.rules.ts`](../../../app/src/modules/promotions/rules/promotion-evaluator.rules.ts#L394)       | `resolvePromotionOutcome` | ramas               |
| Destino        | [`promotion-context.service.ts`](../../../app/src/modules/promotions/services/promotion-context.service.ts#L232)    | `resolveTargetOpenPeriod` | 409                 |
| Alta           | [`prisma-promotion.dao.ts`](../../../app/src/modules/promotions/dao/prisma-promotion.dao.ts#L448)                   | `createPromotionInIes`    | plan de mejora      |
| Historial      | [`prisma-promotion.dao.ts`](../../../app/src/modules/promotions/dao/prisma-promotion.dao.ts#L495)                   | `findPromotionById`       | vistas consolidadas |
