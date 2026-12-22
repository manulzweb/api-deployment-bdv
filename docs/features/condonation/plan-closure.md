# Cierre de condonación

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Identificación

- Casos de uso: [UC-131](../../use-cases/condonation/UC-131-close-condonation.md), [UC-132](../../use-cases/condonation/UC-132-read-closing-record.md)
- Nombre: Cierre de condonación
- Dominio: condonation
- Estado: Parcialmente implementado (bloqueos sin salida, F-CON-03)

## Objetivo

Certificar el cumplimiento y cambiar la causa del beneficiario `GRADUATED` de `GRADUATION` a `CONDONATION` (el estado no cambia); consultar la constancia.

## Actores

ADMIN emite; los roles con `reports:view` consultan dentro de su alcance.

## Precondiciones

Plan COMPLETED con horas cumplidas, evidencia aceptada y sin pendientes; todos los demás planes COMPLETED; beneficiario GRADUATED con causa GRADUATION.

## Disparador

La Secretaría cierra la condonación.

## Ruta feliz

1. `POST :id/close` con `reason` y `requirementsVerified: true`.
2. El guard exige `plan:approve`; el servicio exige además rol ADMIN.
3. Acceso al plan, lock por beneficiario y relectura.
4. `assertClosureReady` y comprobación de los demás planes.
5. `updateMany` del beneficiario `GRADUATED`/`GRADUATION` → causa `CONDONATION` y fila en `beneficiary_status_history` (`GRADUATED` → `GRADUATED`, causa `CONDONATION`) con `id` = id del plan.
6. Auditoría `STATUS_CHANGE` de `beneficiary` en la misma transacción.
7. 200 con la constancia. La lectura reconstruye la constancia desde ese historial.

## Flujos alternativos

No hay documento generado (PDF): la constancia es un JSON derivado del historial.

## Flujos de excepción

| Status | Mensaje                                                          | Condición                                                | Origen                                                                                                        |
| ------ | ---------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 403    | `Only administrators can certify completion.`                    | SUPERVISOR intenta cerrar                                | [`closure.service.ts:50`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L50)         |
| 400    | errores Zod                                                      | Sin `reason` o sin `requirementsVerified: true`          | transversal                                                                                                   |
| 404    | `Condonation plan "<id>" does not exist.`                        | Plan inexistente o fuera de alcance                      | [`plan-access.service.ts:72`](../../../app/src/modules/condonation-plans/services/plan-access.service.ts#L72) |
| 404    | `Closing record not found.`                                      | El plan no generó cierre                                 | [`closure.service.ts:43`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L43)         |
| 409    | `The plan must be completed.`                                    | Plan no COMPLETED                                        | [`closure.service.ts:22`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L22)         |
| 409    | `The committed hours have not been fulfilled.`                   | Horas insuficientes                                      | [`closure.service.ts:25`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L25)         |
| 409    | `An accepted evidence file and no pending reviews are required.` | Evidencias                                               | [`closure.service.ts:28`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L28)         |
| 409    | `Other plans remain incomplete.`                                 | Algún plan no COMPLETED                                  | [`closure.service.ts:59`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L59)         |
| 409    | `The beneficiary must be a graduate awaiting condonation.`       | Beneficiario no GRADUATED (o ya con causa CONDONATION)   | [`closure.service.ts:62`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L62)         |
| 401    | (guard de autenticación; puede incluir `errorCode`)              | Sin JWT válido o sin sesión/usuario vigente              | transversal                                                                                                   |
| 403    | (guard de autorización)                                          | El rol no tiene ningún permiso exigido (deny-by-default) | [`require-permission.decorator.ts`](../../../app/src/common/decorators/require-permission.decorator.ts)       |
| 403    | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`)     | POST/PATCH sin token CSRF válido, también con Bearer     | [`csrf.ts`](../../../app/src/config/csrf.ts#L93)                                                              |
| 429    | ThrottlerException                                               | Límite global (100 peticiones/s) o el propio de la ruta  | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                                                       |
| 500    | Internal server error                                            | IES sin esquema migrado o error no controlado            | [`tenant-prisma.service.ts`](../../../app/src/database/tenant-prisma.service.ts#L55)                          |

No hay filtro de excepciones propio: el cuerpo es el de NestJS, `{statusCode, message, error}`; en validación Zod `message` es una lista.

## Postcondiciones

Beneficiario GRADUATED con causa CONDONATION (terminal), historial y auditoría.

## Contrato de API

Prefijo `/api/v1`. Headers: `Authorization: Bearer <jwt>`. Las peticiones que no son GET exigen además `X-CSRF-Token` (obtenido en `GET /api/v1/csrf-token`) y las cookies `csrf_client` y `csrf_token` (con prefijo `__Host-` en producción).

### POST /api/v1/condonation-plans/{id}/close

- Permiso: `plan:approve (solo ADMIN)`. Roles: ADMIN.
- Path params: `id`: string 1-100 sin espacios en los extremos.
- Query: no tiene (no aplica).
- Body: estricto: `reason` 1-500; `requirementsVerified` literal `true`.
- Response: `{planId,beneficiaryId,periodId,approvedById,issuedAt,reason,status:"GRADUATED",cause:"CONDONATION"}`
- Códigos: 200, 400, 401, 403, 404, 409, 429.

```http
POST /api/v1/condonation-plans/<uuid>/close
{"reason":"Requisitos verificados","requirementsVerified":true}

200 {"planId":"<uuid>","beneficiaryId":"ben-ficticio-1","periodId":"per-2026-2","approvedById":"<uuid>","issuedAt":"2026-12-01T15:00:00.000Z","reason":"Requisitos verificados","status":"GRADUATED","cause":"CONDONATION"}
```

### GET /api/v1/condonation-plans/{id}/closure

- Permiso: `reports:view`. Roles: ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT.
- Path params: `id`: string 1-100 sin espacios en los extremos.
- Query: no tiene (no aplica).
- Body: no aplica
- Response: igual que la constancia del cierre
- Códigos: 200, 400, 401, 403, 404, 429.

```http
GET /api/v1/condonation-plans/<uuid>/closure

200 {"planId":"<uuid>","status":"GRADUATED","cause":"CONDONATION"}  (abreviado)
```

## Reglas de negocio

- **BR-CON-18** Solo ADMIN emite el cierre de condonación. [`closure.service.ts:48`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L48)
- **BR-CON-19** El cierre exige plan COMPLETED, horas cumplidas, al menos una evidencia ACCEPTED y ninguna PENDING. [`closure.service.ts:20`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L20)
- **BR-CON-20** El cierre exige que todos los planes del beneficiario estén COMPLETED. [`closure.service.ts:57`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L57)
- **BR-CON-21** El cierre solo pasa la causa de GRADUATION a CONDONATION (el estado sigue GRADUATED) y deja historial con id igual al del plan. [`closure.dao.ts:39`](../../../app/src/modules/condonation-plans/dao/closure.dao.ts#L39)

## Componentes involucrados

`PlanWorkflowController`, `ClosureService`, `ClosureDao` (clase concreta Prisma), `PlanAccessService`, `CondonationPlanDao`, `AuditLogger`.

## Seguridad

JWT + sesión; CSRF en el cierre; doble control de rol. La consulta aplica alcance. `requirementsVerified` es una declaración del ADMIN, no una comprobación adicional.

Riesgos:

- **F-CON-03** (technical, confirmado, alta): La condonación queda bloqueada para siempre si el beneficiario tiene cualquier plan que no sea COMPLETED (borrador abandonado, REJECTED, PARTIAL, NOT_COMPLETED); no existe endpoint para anular o borrar planes y los resultados son finales. Un COMPLETED con horas insuficientes tampoco puede corregirse. Evidencia: [`closure.service.ts:57`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L57), [`plan-status.rules.ts:27`](../../../app/src/modules/condonation-plans/rules/plan-status.rules.ts#L27). Recomendación: Definir qué planes cuentan para el cierre y añadir anulación auditada.
- **F-CON-05** (technical, confirmado, media): Las versiones reemplazadas siguen contando: una v1 ACCEPTED con v2 REJECTED permite el cierre, y una v1 PENDING reemplazada lo bloquea. Evidencia: [`prisma-condonation-plan.dao.ts:230`](../../../app/src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts#L230), [`closure.service.ts:26`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L26). Recomendación: Contar solo la última versión de cada cadena.
- **F-CON-06** (security, confirmado, media): Las horas ejecutadas son autodeclaradas (también por el estudiante) sin revisión por registro, sin validar executedOn contra las fechas del plan ni contra hoy, sin tope por actividad y sin idempotencia; el cierre usa la suma global. Evidencia: [`record-execution.schema.ts:6`](../../../app/src/modules/condonation-plans/schemas/record-execution.schema.ts#L6), [`plan-executions.service.ts:38`](../../../app/src/modules/condonation-plans/services/plan-executions.service.ts#L38), [`closure.service.ts:24`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L24). Recomendación: Validar rango de fechas, comparar por actividad y exigir aprobación o evidencia por ejecución.
- **F-CON-12** (security, confirmado, baja): No hay separación de funciones: un ADMIN puede subir una evidencia, aceptarla él mismo y emitir el cierre. Evidencia: [`evidences.controller.ts:121`](../../../app/src/modules/evidences/evidences.controller.ts#L121), [`index.ts:62`](../../../app/src/common/enums/index.ts#L62). Recomendación: Impedir revisar lo subido por el propio usuario.

## Persistencia

Esquema IES: `beneficiaries`, `beneficiary_status_history`, `condonation_plans`, `evidences`, `activity_executions`; `public.audit_logs`. Lock asesor `(15, hashtext(beneficiaryId))`, compartido con las subidas de evidencia ligadas a plan.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["ADMIN"] --> C(("UC-131 Cerrar"))
  R["Roles con reports view"] --> D(("UC-132 Constancia"))
```

### Secuencia

```mermaid
sequenceDiagram
  participant A as Admin
  participant S as ClosureService
  participant D as PostgreSQL
  A->>S: POST close
  S->>D: lock y relectura del plan
  S->>D: verificar requisitos y demas planes
  S->>D: causa GRADUATION a CONDONATION, historial, auditoria
  S-->>A: 200 constancia
```

### Actividad

```mermaid
flowchart TD
  A["Cerrar"] --> B{"ADMIN"}
  B -- no --> X["403"]
  B -- sí --> C{"Plan y evidencias listos"}
  C -- no --> Y["409"]
  C -- sí --> D{"Todos los planes COMPLETED"}
  D -- no --> Y
  D -- sí --> E{"Beneficiario GRADUATED por GRADUATION"}
  E -- no --> Y
  E -- sí --> F["Causa CONDONATION y constancia"]
```

### Estados del beneficiario

```mermaid
stateDiagram-v2
  GRADUATION --> CONDONATION: cierre (estado GRADUATED)
  CONDONATION --> [*]
```

## Pruebas

Existentes: `closure.service.spec.ts` (requisitos), integración (cierre real, repetición 409, plan nuevo 409), e2e (permisos; usa un `ClosureDao` falso). No cubierto: otros planes incompletos, versiones de evidencia reemplazadas.

## Trazabilidad

| Comportamiento | Archivo                                                                                               | Clase o función        | Evidencia |
| -------------- | ----------------------------------------------------------------------------------------------------- | ---------------------- | --------- |
| Requisitos     | [`closure.service.ts:20`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L20) | `assertClosureReady`   | línea 20  |
| Emisión        | [`closure.service.ts:47`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L47) | `ClosureService.close` | línea 47  |
| Persistencia   | [`closure.dao.ts:32`](../../../app/src/modules/condonation-plans/dao/closure.dao.ts#L32)              | `ClosureDao.issue`     | línea 32  |
| Lectura        | [`closure.dao.ts:11`](../../../app/src/modules/condonation-plans/dao/closure.dao.ts#L11)              | `ClosureDao.find`      | línea 11  |
