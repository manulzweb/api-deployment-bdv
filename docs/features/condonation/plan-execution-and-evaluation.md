# Ejecución, informe y evaluación del plan

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Identificación

- Casos de uso: [UC-128](../../use-cases/condonation/UC-128-record-plan-activity.md), [UC-129](../../use-cases/condonation/UC-129-submit-activity-report.md), [UC-130](../../use-cases/condonation/UC-130-evaluate-activity-report.md)
- Nombre: Ejecución, informe y evaluación del plan
- Dominio: condonation
- Estado: Parcialmente implementado (se registran ejecuciones pero no se pueden consultar, F-CON-07)

## Objetivo

Registrar actividades ejecutadas, presentar el informe y evaluarlo.

## Actores

IES_OPERATOR y STUDENT registran; IES_OPERATOR presenta; ADMIN y SUPERVISOR evalúan.

## Precondiciones

Plan APPROVED o IN_PROGRESS para registrar; IN_PROGRESS para presentar; REPORT_SUBMITTED para evaluar.

## Disparador

El beneficiario realiza una actividad; se cierra la ejecución.

## Ruta feliz

1. `POST :id/activities`: acceso y alcance, estado APPROVED/IN_PROGRESS, `planActivityId` del plan.
2. Inserta la ejecución, audita `CREATE` de `activity_execution`.
3. Si estaba APPROVED, pasa a IN_PROGRESS (auditado con motivo `First activity execution recorded.`).
4. Suma las horas y responde 201 con el avance.
5. `submit-report`: IN_PROGRESS -> REPORT_SUBMITTED.
6. `evaluate`: REPORT_SUBMITTED -> COMPLETED, PARTIAL o NOT_COMPLETED con semáforo y observaciones.

## Flujos alternativos

La evaluación no comprueba horas ni evidencias: se puede declarar COMPLETED sin ellas (lo exige después el cierre). `observations` es opcional en cualquier resultado.

## Flujos de excepción

| Status | Mensaje                                                                                         | Condición                                                | Origen                                                                                                                  |
| ------ | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 400    | errores Zod                                                                                     | Body inválido                                            | transversal                                                                                                             |
| 404    | `Condonation plan "<id>" does not exist.`                                                       | Plan inexistente o fuera de alcance                      | [`plan-access.service.ts:72`](../../../app/src/modules/condonation-plans/services/plan-access.service.ts#L72)           |
| 404    | `Activity "<id>" does not belong to condonation plan "<id>".`                                   | Actividad de otro plan                                   | [`plan-executions.service.ts:100`](../../../app/src/modules/condonation-plans/services/plan-executions.service.ts#L100) |
| 409    | `Executed activities are recorded only in APPROVED or IN_PROGRESS plans; this one is <status>.` | Estado no ejecutable                                     | [`plan-status.rules.ts:86`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L86)                  |
| 409    | `A condonation plan cannot change from <from> to <to>.`                                         | Informe o evaluación fuera de orden                      | [`plan-status.rules.ts:69`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L69)                  |
| 409    | `The condonation plan status changed meanwhile; read it again and retry.`                       | Dos primeras ejecuciones simultáneas u otra transición   | [`plan-access.service.ts:63`](../../../app/src/modules/condonation-plans/services/plan-access.service.ts#L63)           |
| 401    | (guard de autenticación; puede incluir `errorCode`)                                             | Sin JWT válido o sin sesión/usuario vigente              | transversal                                                                                                             |
| 403    | (guard de autorización)                                                                         | El rol no tiene ningún permiso exigido (deny-by-default) | [`require-permission.decorator.ts`](../../../app/src/common/decorators/require-permission.decorator.ts)                 |
| 403    | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`)                                    | POST/PATCH sin token CSRF válido, también con Bearer     | [`csrf.ts`](../../../app/src/config/csrf.ts#L93)                                                                        |
| 429    | ThrottlerException                                                                              | Límite global (100 peticiones/s) o el propio de la ruta  | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                                                                 |
| 500    | Internal server error                                                                           | IES sin esquema migrado o error no controlado            | [`tenant-prisma.service.ts`](../../../app/src/database/tenant-prisma.service.ts#L55)                                    |

No hay filtro de excepciones propio: el cuerpo es el de NestJS, `{statusCode, message, error}`; en validación Zod `message` es una lista.

## Postcondiciones

Ejecución persistida; plan en IN_PROGRESS, REPORT_SUBMITTED o un estado final.

## Contrato de API

Prefijo `/api/v1`. Headers: `Authorization: Bearer <jwt>`. Las peticiones que no son GET exigen además `X-CSRF-Token` (obtenido en `GET /api/v1/csrf-token`) y las cookies `csrf_client` y `csrf_token` (con prefijo `__Host-` en producción).

### POST /api/v1/condonation-plans/{id}/activities

- Permiso: `plan:activities:record`. Roles: IES_OPERATOR, STUDENT.
- Path params: `id`: string 1-100 sin espacios en los extremos.
- Query: no tiene (no aplica).
- Body: estricto: `planActivityId` 1-100; `executedOn` `YYYY-MM-DD`; `hours` >0, <=2000, 2 decimales; `description` 1-2000.
- Response: `{id,planId,planActivityId,executedOn,hours,description,createdAt,progress}`
- Códigos: 201, 400, 401, 403, 404, 409, 429.

```http
POST /api/v1/condonation-plans/<uuid>/activities
{"planActivityId":"<uuid>","executedOn":"2026-09-10","hours":8.25,"description":"Club de lectura"}

201 {"hours":8.25,"progress":{"completedHours":8.25,"totalIntensityHours":40,"completionPercentage":20.63}}  (abreviado)
```

### POST /api/v1/condonation-plans/{id}/submit-report

- Permiso: `plan:edit`. Roles: IES_OPERATOR.
- Path params: `id`: string 1-100 sin espacios en los extremos.
- Query: no tiene (no aplica).
- Body: no aplica
- Response: plan detallado: `id, iesId, beneficiaryId, periodId, modality, year, observations, durationValue, durationUnit, intensityHours, startDate, endDate, status, isLocked, reviewNotes, version, rejectionCount, trafficLight, createdById, approvedById, approvedAt, createdAt, updatedAt, activities[{id,catalogItemId,description,committedHours}], progress{completedHours,totalIntensityHours,completionPercentage}, evidenceCounts{PENDING,ACCEPTED,REJECTED}`.
- Códigos: 200, 400, 401, 403, 404, 409, 429.

```http
POST /api/v1/condonation-plans/<uuid>/submit-report

200 {"status":"REPORT_SUBMITTED"}  (abreviado)
```

### POST /api/v1/condonation-plans/{id}/evaluate

- Permiso: `plan:approve`. Roles: ADMIN, SUPERVISOR.
- Path params: `id`: string 1-100 sin espacios en los extremos.
- Query: no tiene (no aplica).
- Body: estricto: `result` COMPLETED, PARTIAL o NOT_COMPLETED; `observations` opcional 1-5000.
- Response: plan detallado: `id, iesId, beneficiaryId, periodId, modality, year, observations, durationValue, durationUnit, intensityHours, startDate, endDate, status, isLocked, reviewNotes, version, rejectionCount, trafficLight, createdById, approvedById, approvedAt, createdAt, updatedAt, activities[{id,catalogItemId,description,committedHours}], progress{completedHours,totalIntensityHours,completionPercentage}, evidenceCounts{PENDING,ACCEPTED,REJECTED}`.
- Códigos: 200, 400, 401, 403, 404, 409, 429.

```http
POST /api/v1/condonation-plans/<uuid>/evaluate
{"result":"PARTIAL","observations":"Faltan horas"}

200 {"status":"PARTIAL","trafficLight":"YELLOW"}  (abreviado)
```

## Reglas de negocio

- **BR-CON-10** Transiciones de estado permitidas según la tabla TRANSITIONS; los tres resultados son finales. [`plan-status.rules.ts:16`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L16)
- **BR-CON-13** Cambiar de estado es compare-and-set; si otro request lo cambió se responde 409. [`prisma-condonation-plan.dao.ts:195`](../../../app/src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts#L195)
- **BR-CON-14** Solo se registran actividades en planes APPROVED o IN_PROGRESS y sobre una actividad comprometida del mismo plan. [`plan-executions.service.ts:38`](../../../app/src/modules/condonation-plans/services/plan-executions.service.ts#L38)
- **BR-CON-15** La primera ejecución pasa el plan de APPROVED a IN_PROGRESS. [`plan-executions.service.ts:54`](../../../app/src/modules/condonation-plans/services/plan-executions.service.ts#L54)
- **BR-CON-16** El avance es horas ejecutadas sobre comprometidas, sin tope de 100 %. [`plan-progress.rules.ts:11`](../../../app/src/modules/condonation-plans/rules/plan-progress.rules.ts#L11)
- **BR-CON-17** El resultado de la evaluación fija el semáforo: COMPLETED GREEN, PARTIAL YELLOW, NOT_COMPLETED RED. [`plan-status.rules.ts:50`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L50)

## Componentes involucrados

`PlanExecutionController`, `PlanExecutionsService`, `PlanWorkflowController`, `PlanWorkflowService`, `PrismaActivityExecutionDao`, `PrismaCondonationPlanDao`, `AuditLogger`.

## Seguridad

JWT + sesión y CSRF; alcance por beneficiario. Registro: IES_OPERATOR y STUDENT. Evaluación: ADMIN y SUPERVISOR. Auditoría de ejecución y transiciones.

Riesgos:

- **F-CON-06** (security, confirmado, media): Las horas ejecutadas son autodeclaradas (también por el estudiante) sin revisión por registro, sin validar executedOn contra las fechas del plan ni contra hoy, sin tope por actividad y sin idempotencia; el cierre usa la suma global. Evidencia: [`record-execution.schema.ts:6`](../../../app/src/modules/condonation-plans/schemas/record-execution.schema.ts#L6), [`plan-executions.service.ts:38`](../../../app/src/modules/condonation-plans/services/plan-executions.service.ts#L38), [`closure.service.ts:24`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L24). Recomendación: Validar rango de fechas, comparar por actividad y exigir aprobación o evidencia por ejecución.
- **F-CON-07** (technical, confirmado, media): No existe endpoint para consultar las ejecuciones registradas (solo la suma); quien evalúa el informe no puede ver fechas ni descripciones por la API de planes. El header Location del POST apunta a un recurso inexistente. Evidencia: [`plan-execution.controller.ts:31`](../../../app/src/modules/condonation-plans/plan-execution.controller.ts#L31). Recomendación: Añadir GET de ejecuciones.
- **F-CON-03** (technical, confirmado, alta): La condonación queda bloqueada para siempre si el beneficiario tiene cualquier plan que no sea COMPLETED (borrador abandonado, REJECTED, PARTIAL, NOT_COMPLETED); no existe endpoint para anular o borrar planes y los resultados son finales. Un COMPLETED con horas insuficientes tampoco puede corregirse. Evidencia: [`closure.service.ts:57`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L57), [`plan-status.rules.ts:27`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L27). Recomendación: Definir qué planes cuentan para el cierre y añadir anulación auditada.

## Persistencia

`activity_executions` (CHECK horas > 0), `condonation_plans` (CHECK semáforo), `audit_logs`, en una transacción. Triggers de recálculo de riesgo observan estas tablas. Sin clave de idempotencia: un reintento duplica horas.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  O["IES_OPERATOR o STUDENT"] --> A(("UC-128 Registrar"))
  P["IES_OPERATOR"] --> B(("UC-129 Informe"))
  R["ADMIN o SUPERVISOR"] --> C(("UC-130 Evaluar"))
```

### Secuencia

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant D as PostgreSQL
  C->>A: POST activities
  A->>D: leer plan y comprobar alcance
  A->>D: insert ejecucion y auditoria
  A->>D: APPROVED a IN_PROGRESS si aplica
  A->>D: sumar horas
  A-->>C: 201 con avance
```

### Actividad

```mermaid
flowchart TD
  A["Registrar"] --> B{"APPROVED o IN_PROGRESS"}
  B -- no --> X["409"]
  B -- sí --> C{"Actividad del plan"}
  C -- no --> Y["404"]
  C -- sí --> D["Guardar y sumar"] --> E["201"]
```

### Estados

```mermaid
stateDiagram-v2
  APPROVED --> IN_PROGRESS: primera ejecucion
  IN_PROGRESS --> REPORT_SUBMITTED: informe
  REPORT_SUBMITTED --> COMPLETED
  REPORT_SUBMITTED --> PARTIAL
  REPORT_SUBMITTED --> NOT_COMPLETED
  COMPLETED --> [*]
  PARTIAL --> [*]
  NOT_COMPLETED --> [*]
```

## Pruebas

Existentes: `condonation-plans.spec.ts`, `plan-progress.rules.spec.ts`, `plan-status.rules.spec.ts`, e2e e integración. No cubierto: fechas de ejecución fuera del plan, reintentos, registros concurrentes.

## Trazabilidad

| Comportamiento    | Archivo                                                                                                                      | Clase o función                | Evidencia |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | --------- |
| Registro          | [`plan-executions.service.ts:32`](../../../app/src/modules/condonation-plans/services/plan-executions.service.ts#L32)        | `PlanExecutionsService.record` | línea 32  |
| Inicio automático | [`plan-executions.service.ts:70`](../../../app/src/modules/condonation-plans/services/plan-executions.service.ts#L70)        | `startExecution`               | línea 70  |
| Informe           | [`plan-workflow.service.ts:108`](../../../app/src/modules/condonation-plans/services/plan-workflow.service.ts#L108)          | `submitReport`                 | línea 108 |
| Evaluación        | [`plan-workflow.service.ts:119`](../../../app/src/modules/condonation-plans/services/plan-workflow.service.ts#L119)          | `evaluate`                     | línea 119 |
| Avance            | [`plan-progress.rules.ts:11`](../../../app/src/modules/condonation-plans/rules/plan-progress.rules.ts#L11)                   | `planProgress`                 | línea 11  |
| Suma de horas     | [`prisma-activity-execution.dao.ts:51`](../../../app/src/modules/condonation-plans/dao/prisma-activity-execution.dao.ts#L51) | `sumHoursOfPlan`               | línea 51  |
