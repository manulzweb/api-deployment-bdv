# Solicitud, aprobación y rechazo de cierre por IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor                                             |
| ------------ | ------------------------------------------------- |
| Casos de uso | UC-037, UC-038, UC-039                            |
| Nombre       | Solicitud, aprobación y rechazo de cierre por IES |
| Dominio      | institutions                                      |
| Estado       | Implementado                                      |

## Objetivo

Permitir que un operador pida cerrar el periodo para su IES y que un ADMIN apruebe o rechace. No existe reapertura individual.

## Actores

IES_OPERATOR (solicita), ADMIN (aprueba o rechaza).

## Precondiciones

Periodo existente; para solicitar y aprobar, `OPEN`.

## Disparador

`POST …/ies/{iesId}/request-closure`, `…/close`, `…/reject-closure`.

## Ruta feliz

1. CSRF, autenticación, rate limit y permiso (`period-closure:request` o `period-closure:approve`) ([`academic-periods.controller.ts:292`](../../../app/src/modules/academic-periods/academic-periods.controller.ts#L292)).
2. Solicitud: comprueba alcance antes de la transacción, IES y periodo; exige `OPEN`, sin cierre ni solicitud pendiente; guarda `closureRequestedAt`, `closureRequestedById`, `closureRequestReason`; audita `STATUS_CHANGE` ([`period-ies.service.ts:91`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L91)).
3. Aprobación: bloquea la fila del periodo (`FOR NO KEY UPDATE`), exige `OPEN` y solicitud pendiente; marca `closed`, `closedAt`, `closingReason` (motivo enviado o el de la solicitud); audita ([`period-ies.service.ts:126`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L126)).
4. Tras el commit publica `period-ies.closed`, que lanza evaluaciones de promoción de esa IES ([`promotion-events.listener.ts:40`](../../../app/src/modules/promotions/listeners/promotion-events.listener.ts#L40)); un disparador encola el riesgo final ([`20261220120000_risk_engine/migration.sql:58`](../../../app/prisma/migrations/20261220120000_risk_engine/migration.sql#L58)).
5. Rechazo: exige solicitud pendiente, borra los tres campos y audita con el motivo ([`period-ies.service.ts:170`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L170)).
6. Responde `200` con la configuración.

## Flujos alternativos

- Tras un rechazo el operador puede volver a solicitar.
- El rechazo no comprueba el estado del periodo: puede rechazarse una solicitud pendiente de un periodo cerrado globalmente.
- El cierre global no resuelve solicitudes pendientes.
- El motivo de rechazo queda solo en la auditoría.

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                                                                | Condición y origen                                                                                                                                 |
| ---- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400  | Lista de mensajes de validación Zod                                    | Entrada que no cumple `closePeriodSchema`, `rejectClosureSchema` o los identificadores                                                             |
| 401  | Unauthorized                                                           | Sin token o sesión inválida                                                                                                                        |
| 403  | Forbidden                                                              | El rol no tiene el permiso ([`academic-periods.controller.ts:321`](../../../app/src/modules/academic-periods/academic-periods.controller.ts#L321)) |
| 403  | Invalid or missing CSRF token (`code: INVALID_CSRF_TOKEN`)             | Escritura sin token CSRF válido ([`csrf.ts:101`](../../../app/src/config/csrf.ts#L101))                                                            |
| 404  | Not Found                                                              | Operador sobre otra IES ([`period-ies.service.ts:96`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L96))               |
| 404  | IES "…" does not exist.                                                | [`period-ies.service.ts:220`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L220)                                       |
| 404  | Academic period "…" does not exist.                                    | [`academic-periods.service.ts:117`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L117)                           |
| 409  | Only an OPEN period can receive a closure request (current status: …). | [`period-ies.service.ts:102`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L102)                                       |
| 409  | Only an OPEN period can be closed for an IES.                          | [`period-ies.service.ts:136`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L136)                                       |
| 409  | The IES has already closed this period.                                | [`period-ies.service.ts:255`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L255)                                       |
| 409  | A closure request is already pending for the IES.                      | [`period-ies.service.ts:262`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L262)                                       |
| 409  | There is no pending closure request for the IES.                       | [`period-ies.service.ts:272`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L272)                                       |
| 429  | ThrottlerException: Too Many Requests                                  | Se supera el límite de peticiones                                                                                                                  |

## Postcondiciones

Aprobado: la IES no puede escribir notas en el periodo (`canWriteGrades` falso, `isClosedForIes` verdadero). Rechazado: sin solicitud pendiente.

## Contrato de API

Headers: `Authorization: Bearer <token>`; en escrituras además `X-CSRF-Token: <token>` y las cookies CSRF firmadas (`csrf_client`, `csrf_token`; con prefijo `__Host-` en producción). Path `periodId`, `iesId`. Sin query. Respuesta `200`: configuración:

```json
{
  "id": "44444444-4444-4444-8444-444444444444",
  "periodId": "33333333-3333-4333-8333-333333333333",
  "iesId": "11111111-1111-4111-8111-111111111111",
  "extendedDeadline": null,
  "extensionReason": null,
  "closed": false,
  "closedAt": null,
  "closingReason": null,
  "closureRequestedAt": "2027-06-01T15:00:00.000Z",
  "closureRequestedById": "55555555-5555-4555-8555-555555555555",
  "closureRequestReason": "Carga completa",
  "createdAt": "2027-06-01T15:00:00.000Z",
  "updatedAt": "2027-06-01T15:00:00.000Z"
}
```

### `POST /api/v1/academic-periods/{periodId}/ies/{iesId}/request-closure`

Cuerpo opcional `{ "reason": "Carga completa" }` (1-500 o `null`). Permiso `period-closure:request` (solo IES_OPERATOR). Códigos: 200, 400, 401, 403, 404, 409, 429.

### `POST /api/v1/academic-periods/{periodId}/ies/{iesId}/close`

Cuerpo opcional `{ "reason": "Verificado" }`. Permiso `period-closure:approve`. Mismos códigos.

### `POST /api/v1/academic-periods/{periodId}/ies/{iesId}/reject-closure`

Cuerpo obligatorio `{ "reason": "Faltan notas" }` (1-500). Permiso `period-closure:approve`. Mismos códigos.

## Reglas de negocio

- **BR-INS-28**: Solicitar cierre exige periodo OPEN, IES del operador, sin cierre previo ni solicitud pendiente ([`period-ies.service.ts:91`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L91)).
- **BR-INS-29**: Aprobar exige solicitud pendiente y periodo OPEN; bloquea la fila del periodo antes de leer ([`period-ies.service.ts:126`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L126)).
- **BR-INS-30**: Rechazar exige motivo y solicitud pendiente, borra los datos de la solicitud y permite solicitar de nuevo ([`period-ies.service.ts:170`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L170)).
- **BR-INS-32**: Una IES puede escribir notas solo si el periodo está OPEN, no cerró para ella y no venció su plazo efectivo ([`period-ies.service.ts:193`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L193)).

## Componentes involucrados

`PeriodIesService`, `PrismaPeriodIesConfigDao`, `PrismaAcademicPeriodDao.lockForClosure`, `ScopeService`, `AuditLogger`, `EventPublisher`.

## Seguridad

- **Autenticación y controles de entrada:** Guardas globales: CSRF de doble envío (`X-CSRF-Token` y cookies firmadas; el middleware no exime rutas con Bearer: [`app.setup.ts:82`](../../../app/src/app.setup.ts#L82), [`csrf.ts:36`](../../../app/src/config/csrf.ts#L36)), autenticación (JWT + sesión), rate limit (100 peticiones por segundo por cuenta y ruta: [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)) y permiso `period-closure:request | period-closure:approve` ([`index.ts:49`](../../../app/src/common/enums/index.ts#L49)). Deny-by-default: toda ruta declara permiso o `@Can.Anyone()`.
- **Autorización y permiso:** Separación de funciones: quien solicita no aprueba.
- **Roles:** IES_OPERATOR solicita; ADMIN aprueba o rechaza.
- **Alcance:** Solicitud limitada a la IES del operador ([`period-ies.service.ts:96`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L96)); aprobación y rechazo globales.
- **Validaciones:** Estado del periodo y de la solicitud.
- **Abuso:** Se puede solicitar de nuevo sin límite tras cada rechazo.
- **Auditoría:** `STATUS_CHANGE` en `period_ies_configs` con `iesId` y motivo.
- **Riesgos:** Rechazo sin bloqueo concurrente con la aprobación (F-INS-01); solicitudes huérfanas tras cierre global (F-INS-09); cierre irreversible por IES (F-INS-02).

## Persistencia

`period_ies_configs` (FK del solicitante a `user`; `CHECK` de par solicitud/solicitante y `closed` implica `closed_at`: [`20261215100000_period_closure_request/migration.sql:10`](../../../app/prisma/migrations/20261215100000_period_closure_request/migration.sql#L10)), bloqueo en `academic_periods` al aprobar, `audit_logs`, `risk_jobs` por disparador.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["IES_OPERATOR y ADMIN"]
  A --> U0(["Solicitar cierre"])
  A --> U1(["Aprobar cierre"])
  A --> U2(["Rechazar cierre"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  actor O as Operador
  actor A as Admin
  participant S as PeriodIesService
  participant DB as PostgreSQL
  participant E as EventPublisher
  O->>S: POST request-closure
  S->>DB: guardar solicitud y auditar
  A->>S: POST close
  S->>DB: bloquear periodo
  S->>DB: marcar closed y auditar
  S->>E: period-ies.closed
  S-->>A: 200 configuracion
```

### Actividad

```mermaid
flowchart TD
  X["Solicitud"] --> O{"Periodo OPEN, sin cierre ni pendiente"}
  O -- no --> E["409"]
  O -- si --> P["Pendiente"] --> D{"Decisión del ADMIN"}
  D -- aprobar --> C["Cerrado para la IES"]
  D -- rechazar --> R["Sin solicitud"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> SinSolicitud
  SinSolicitud --> Pendiente: request
  Pendiente --> SinSolicitud: reject
  Pendiente --> Cerrado: approve
  Cerrado --> [*]
```

## Pruebas

**Existentes:** `periods.spec.ts` (solicitud, aprobación, rechazo, bloqueo previo, alcance), `academic-periods.e2e-spec.ts` (403, 404, 409 y nueva solicitud), `ies-periods.integration-spec.ts` (`closure_request_pair_check`).

**No cubierto:** Aprobación y rechazo concurrentes, evento `period-ies.closed`, rechazo en periodo cerrado.

**Recomendadas:** Integración concurrente de aprobar y rechazar.

## Trazabilidad

| Comportamiento       | Archivo                                                                                                               | Clase o función  | Evidencia           |
| -------------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------- | ------------------- |
| Alcance del operador | [`period-ies.service.ts:96`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L96)            | `requestClosure` | `assertIesAccess`   |
| Bloqueo al aprobar   | [`prisma-academic-period.dao.ts:46`](../../../app/src/modules/academic-periods/dao/prisma-academic-period.dao.ts#L46) | `lockForClosure` | `FOR NO KEY UPDATE` |
| Rechazo              | [`period-ies.service.ts:182`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L182)          | `rejectClosure`  | campos a null       |
