# Envío y revisión de planes

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Identificación

- Casos de uso: [UC-126](../../use-cases/condonation/UC-126-submit-plan-for-review.md), [UC-127](../../use-cases/condonation/UC-127-review-condonation-plan.md)
- Nombre: Envío y revisión de planes
- Dominio: condonation
- Estado: Implementado

## Objetivo

Enviar un plan a revisión (congelando una versión) y aprobarlo o rechazarlo.

## Actores

IES_OPERATOR envía; ADMIN y SUPERVISOR deciden.

## Precondiciones

Plan en DRAFT o REJECTED para enviar; IN_REVIEW para decidir.

## Disparador

El operador envía el plan; la Secretaría decide.

## Ruta feliz

Envío: acceso y alcance; transición válida; lock por beneficiario; solapamiento; `version+1` si venía de REJECTED; compare-and-set de estado; auditoría `STATUS_CHANGE`; inserta la versión IN_REVIEW; 200.

Revisión: valida `decision`; APPROVE registra `approvedById/approvedAt`, REJECT guarda `reviewNotes` y suma `rejectionCount`; compare-and-set; auditoría; escribe el resultado en la versión IN_REVIEW; 200. Todo en una transacción.

## Flujos alternativos

Rechazo y reenvío: REJECTED permite corregir y volver a enviar con nueva versión.

## Flujos de excepción

| Status | Mensaje                                                                   | Condición                                                | Origen                                                                                                              |
| ------ | ------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 400    | `A rejection requires observations.`                                      | REJECT sin observaciones                                 | [`plan-workflow.service.ts:179`](../../../app/src/modules/condonation-plans/services/plan-workflow.service.ts#L179) |
| 404    | `Condonation plan "<id>" does not exist.`                                 | Plan inexistente o fuera de alcance                      | [`plan-access.service.ts:72`](../../../app/src/modules/condonation-plans/services/plan-access.service.ts#L72)       |
| 409    | `A condonation plan cannot change from <from> to <to>.`                   | Estado no admite el paso                                 | [`plan-status.rules.ts:69`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L69)              |
| 409    | solapamiento de fechas                                                    | Otro plan activo al enviar                               | [`plan-content.rules.ts:91`](../../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L91)            |
| 409    | `The condonation plan status changed meanwhile; read it again and retry.` | Transición concurrente                                   | [`plan-access.service.ts:63`](../../../app/src/modules/condonation-plans/services/plan-access.service.ts#L63)       |
| 401    | (guard de autenticación; puede incluir `errorCode`)                       | Sin JWT válido o sin sesión/usuario vigente              | transversal                                                                                                         |
| 403    | (guard de autorización)                                                   | El rol no tiene ningún permiso exigido (deny-by-default) | [`require-permission.decorator.ts`](../../../app/src/common/decorators/require-permission.decorator.ts)             |
| 403    | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`)              | POST/PATCH sin token CSRF válido, también con Bearer     | [`csrf.ts`](../../../app/src/config/csrf.ts#L93)                                                                    |
| 429    | ThrottlerException                                                        | Límite global (100 peticiones/s) o el propio de la ruta  | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                                                             |
| 500    | Internal server error                                                     | IES sin esquema migrado o error no controlado            | [`tenant-prisma.service.ts`](../../../app/src/database/tenant-prisma.service.ts#L55)                                |

No hay filtro de excepciones propio: el cuerpo es el de NestJS, `{statusCode, message, error}`; en validación Zod `message` es una lista.

## Postcondiciones

IN_REVIEW con versión congelada; o APPROVED/REJECTED con el resultado en la versión.

## Contrato de API

Prefijo `/api/v1`. Headers: `Authorization: Bearer <jwt>`. Las peticiones que no son GET exigen además `X-CSRF-Token` (obtenido en `GET /api/v1/csrf-token`) y las cookies `csrf_client` y `csrf_token` (con prefijo `__Host-` en producción).

### POST /api/v1/condonation-plans/{id}/submit

- Permiso: `plan:edit`. Roles: IES_OPERATOR.
- Path params: `id`: string 1-100 sin espacios en los extremos.
- Query: no tiene (no aplica).
- Body: no aplica
- Response: plan detallado: `id, iesId, beneficiaryId, periodId, modality, year, observations, durationValue, durationUnit, intensityHours, startDate, endDate, status, isLocked, reviewNotes, version, rejectionCount, trafficLight, createdById, approvedById, approvedAt, createdAt, updatedAt, activities[{id,catalogItemId,description,committedHours}], progress{completedHours,totalIntensityHours,completionPercentage}, evidenceCounts{PENDING,ACCEPTED,REJECTED}`.
- Códigos: 200, 400, 401, 403, 404, 409, 429.

```http
POST /api/v1/condonation-plans/<uuid>/submit

200 {"status":"IN_REVIEW","version":1,"isLocked":true}  (abreviado)
```

### POST /api/v1/condonation-plans/{id}/review

- Permiso: `plan:approve`. Roles: ADMIN, SUPERVISOR.
- Path params: `id`: string 1-100 sin espacios en los extremos.
- Query: no tiene (no aplica).
- Body: estricto: `decision` APPROVE o REJECT; `observations` 1-5000 (obligatoria en REJECT).
- Response: plan detallado: `id, iesId, beneficiaryId, periodId, modality, year, observations, durationValue, durationUnit, intensityHours, startDate, endDate, status, isLocked, reviewNotes, version, rejectionCount, trafficLight, createdById, approvedById, approvedAt, createdAt, updatedAt, activities[{id,catalogItemId,description,committedHours}], progress{completedHours,totalIntensityHours,completionPercentage}, evidenceCounts{PENDING,ACCEPTED,REJECTED}`.
- Códigos: 200, 400, 401, 403, 404, 409, 429.

```http
POST /api/v1/condonation-plans/<uuid>/review
{"decision":"REJECT","observations":"Ampliar la fecha final"}

200 {"status":"REJECTED","rejectionCount":1,"reviewNotes":"Ampliar la fecha final"}  (abreviado)
```

## Reglas de negocio

- **BR-CON-05** No puede haber solapamiento de fechas (extremos incluidos) con otro plan activo (IN_REVIEW, APPROVED, IN_PROGRESS, REPORT_SUBMITTED) del beneficiario. [`plan-content.rules.ts:80`](../../../app/src/modules/condonation-plans/rules/plan-content.rules.ts#L80)
- **BR-CON-10** Transiciones de estado permitidas según la tabla TRANSITIONS; los tres resultados son finales. [`plan-status.rules.ts:16`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L16)
- **BR-CON-11** Enviar a revisión congela una versión inmutable; tras un rechazo la versión sube en uno. [`plan-workflow.service.ts:63`](../../../app/src/modules/condonation-plans/services/plan-workflow.service.ts#L63)
- **BR-CON-12** Rechazar exige observaciones e incrementa rejectionCount; aprobar registra aprobador y fecha. [`plan-workflow.service.ts:170`](../../../app/src/modules/condonation-plans/services/plan-workflow.service.ts#L170)
- **BR-CON-13** Cambiar de estado es compare-and-set; si otro request lo cambió se responde 409. [`prisma-condonation-plan.dao.ts:195`](../../../app/src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts#L195)

## Componentes involucrados

`PlanWorkflowController`, `PlanWorkflowService`, `PlanAccessService`, `PrismaCondonationPlanDao.changeStatus`, `PrismaPlanVersionDao`, `AuditLogger`.

## Seguridad

JWT + sesión y CSRF; `plan:edit` para enviar (solo IES_OPERATOR) y `plan:approve` para decidir (ADMIN, SUPERVISOR, alcance global). Auditoría de cada transición con motivo.

Riesgos:

- **F-CON-04** (security, potencial, alta): PATCH del plan comprueba el estado sin bloqueo ni compare-and-set y luego actualiza sin condición de estado; una corrección concurrente con submit/review puede modificar un plan ya enviado o aprobado y divergir de la versión congelada (carrera no reproducida). Evidencia: [`condonation-plans.service.ts:142`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L142), [`prisma-condonation-plan.dao.ts:174`](../../../app/src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts#L174). Recomendación: Actualizar con where status in (DRAFT, REJECTED) o bloquear la fila (FOR UPDATE); hacer lo mismo en submit antes de fotografiar.

## Persistencia

`condonation_plans` (updateMany condicionado al estado), `condonation_plan_versions` (único `plan_id, version`), `audit_logs`; misma transacción. CHECK: REJECTED exige `review_notes`; estados aprobados exigen aprobador y fecha.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  O["IES_OPERATOR"] --> A(("UC-126 Enviar"))
  R["ADMIN o SUPERVISOR"] --> B(("UC-127 Revisar"))
```

### Secuencia

```mermaid
sequenceDiagram
  participant O as Operador
  participant S as Secretaria
  participant A as API
  participant D as PostgreSQL
  O->>A: POST submit
  A->>D: lock, solapamiento, cambio de estado, version
  A-->>O: 200 IN_REVIEW
  S->>A: POST review
  A->>D: cambio de estado, auditoria, resultado de version
  A-->>S: 200
```

### Actividad

```mermaid
flowchart TD
  A["Decisión"] --> B{"Plan IN_REVIEW"}
  B -- no --> X["409"]
  B -- sí --> C{"REJECT"}
  C -- sí --> D{"Hay observaciones"}
  D -- no --> Y["400"]
  D -- sí --> E["REJECTED"]
  C -- no --> F["APPROVED"]
```

### Estados

```mermaid
stateDiagram-v2
  DRAFT --> IN_REVIEW: submit
  REJECTED --> IN_REVIEW: submit
  IN_REVIEW --> APPROVED: approve
  IN_REVIEW --> REJECTED: reject
```

## Pruebas

Existentes: `condonation-plans.spec.ts`, `plan-status.rules.spec.ts`, `plan-input.schema.spec.ts`, e2e e integración del flujo F9. No cubierto: el 409 por `StalePlanStatusError` con concurrencia real.

## Trazabilidad

| Comportamiento        | Archivo                                                                                                                    | Clase o función              | Evidencia |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | --------- |
| Envío                 | [`plan-workflow.service.ts:53`](../../../app/src/modules/condonation-plans/services/plan-workflow.service.ts#L53)          | `PlanWorkflowService.submit` | línea 53  |
| Revisión              | [`plan-workflow.service.ts:85`](../../../app/src/modules/condonation-plans/services/plan-workflow.service.ts#L85)          | `PlanWorkflowService.review` | línea 85  |
| Tabla de transiciones | [`plan-status.rules.ts:16`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L16)                     | `TRANSITIONS`                | línea 16  |
| Compare-and-set       | [`prisma-condonation-plan.dao.ts:187`](../../../app/src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts#L187) | `changeStatus`               | línea 187 |
| Resultado en versión  | [`prisma-plan-version.dao.ts:34`](../../../app/src/modules/condonation-plans/dao/prisma-plan-version.dao.ts#L34)           | `recordOutcome`              | línea 34  |

## Devolución al estudiante

El operador es el intermediario entre la Secretaría y el estudiante. Un plan `REJECTED` se muestra al estudiante como `IN_REVIEW`, sin observaciones, hasta que el operador lo devuelve.

### POST /api/v1/condonation-plans/{id}/return

`IES_OPERATOR`. Cuerpo `{ observations }` (obligatorio). `REJECTED` o `CORRECTED` -> `RETURNED`. La nota reemplaza a `reviewNotes`; el comentario de la Secretaría se conserva en la versión revisada.

### POST /api/v1/condonation-plans/{id}/submit-correction

`STUDENT`. Cuerpo `{ observations }` (obligatorio). `RETURNED` -> `CORRECTED`. El operador revisa la respuesta y reenvía el plan a revisión o lo devuelve otra vez.

Desde `RETURNED` el operador también puede corregir y reenviar el plan, por si el estudiante no responde. Al reenviarlo sube `version` y se limpian las notas entre operador y estudiante.
