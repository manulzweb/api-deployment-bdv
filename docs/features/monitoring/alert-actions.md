# Acciones sobre alertas

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-151](../../use-cases/monitoring/UC-151-list-alert-actions.md), [UC-152](../../use-cases/monitoring/UC-152-add-alert-action.md), [UC-153](../../use-cases/monitoring/UC-153-update-alert-action.md), [UC-154](../../use-cases/monitoring/UC-154-view-action-board.md)
- Nombre: Acciones sobre alertas
- Dominio: monitoring (alert-actions)
- Estado: Implementado

## Objetivo

Registrar y seguir las acciones que la institución toma sobre una alerta.

## Actores

ADMIN, IES_OPERATOR (escritura y lectura), SUPERVISOR (lectura).

## Precondiciones

La alerta existe en `public.v_alerts`.

## Disparador

Petición HTTP.

## Ruta feliz

1. `POST /alerts/{id}/actions` con JWT, CSRF y `students:manage` ([`alert-actions.controller.ts:76`](../../../app/src/modules/alert-actions/alert-actions.controller.ts#L76)).
2. Validación estricta del cuerpo.
3. Lee la alerta (404) y valida alcance por IES ([`alert-actions.service.ts:126`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L126)).
4. Exige alerta `OPEN` y responsable válido ([`alert-actions.service.ts:71`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L71)).
5. En transacción del inquilino crea la acción y audita `CREATE` ([`alert-actions.service.ts:75`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L75)).
6. Responde 201 (el interceptor global añade `Location` en creaciones).

## Flujos alternativos

- PATCH: cambia descripción, responsable (`null` lo quita), fecha (`null` la borra) o estado; `CLOSED` fecha `completedAt`, `OPEN` la borra. No exige que la alerta siga abierta.
- Tablero: `status` `OPEN` por defecto; `overdue=true` limita a `dueDate` anterior a hoy en Colombia; sin vista `v_alert_actions` responde vacío.

## Flujos de excepción

Comunes a todos los endpoints de este documento ([`app.setup.ts:47`](../../../app/src/app.setup.ts#L47), prefijo `/api/v1`):

| HTTP | Condición                                                 | Mensaje / formato                                                                          | Origen                                                                                                         |
| ---- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| 401  | Sin JWT válido, sesión o usuario inexistente              | formato por defecto de Nest                                                                | [`auth.module.ts:54`](../../../app/src/modules/auth/auth.module.ts#L54)                                        |
| 403  | El rol no tiene el permiso (deny-by-default)              | formato por defecto de Nest                                                                | [`require-permission.decorator.ts:24`](../../../app/src/common/decorators/require-permission.decorator.ts#L24) |
| 400  | Zod rechaza parámetro, query o cuerpo (objetos estrictos) | formato por defecto de Nest                                                                | [`app.setup.ts:55`](../../../app/src/app.setup.ts#L55)                                                         |
| 429  | Más de 100 peticiones por segundo por usuario o IP        | formato del throttler                                                                      | [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)                                                      |
| 403  | Token CSRF ausente o inválido en POST/PATCH               | `{"statusCode":403,"code":"INVALID_CSRF_TOKEN","message":"Invalid or missing CSRF token"}` | [`csrf.ts:93`](../../../app/src/config/csrf.ts#L93)                                                            |
| 404  | Alerta inexistente                                        | `Alert not found.`                                                                         | [`alert-actions.service.ts:128`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L128)         |
| 404  | Alerta de otra IES, o `iesId` ajeno en el tablero         | `Not Found`                                                                                | [`alert-actions.service.ts:54`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L54)           |
| 404  | Acción que no es de la alerta                             | `Alert action not found.`                                                                  | [`alert-actions.service.ts:105`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L105)         |
| 409  | Crear en alerta cerrada                                   | `The alert is already closed.`                                                             | [`alert-actions.service.ts:72`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L72)           |
| 400  | Responsable inválido                                      | `The assignee must be an active administrator or operator of the IES.`                     | [`alert-actions.service.ts:140`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L140)         |
| 400  | PATCH sin campos                                          | `Send at least one field to change.`                                                       | [`alert-action.schema.ts:24`](../../../app/src/modules/alert-actions/schemas/alert-action.schema.ts#L24)       |

## Postcondiciones

Acción persistida y auditada. La alerta no cambia.

## Contrato de API

Headers: `Authorization: Bearer <access-token>`; POST/PATCH además `X-CSRF-Token` + cookies `csrf_client` y `csrf_token` (en producción con prefijo `__Host-`) ([`csrf.ts:30`](../../../app/src/config/csrf.ts#L30)). Objeto de respuesta: `id, alertId, iesId, beneficiaryId, studentName, alertType, description, assigneeId, dueDate, status, overdue, createdById, completedAt, createdAt, updatedAt`.

```json
{
  "id": "ac-1",
  "alertId": "al-1",
  "iesId": "ies-demo",
  "beneficiaryId": "ben-demo",
  "studentName": "Estudiante Ficticio",
  "alertType": "RISK_ESCALATION",
  "description": "Llamar al estudiante",
  "assigneeId": null,
  "dueDate": "2027-03-15",
  "status": "OPEN",
  "overdue": false,
  "createdById": "usr-demo",
  "completedAt": null,
  "createdAt": "2027-03-01T10:00:00.000Z",
  "updatedAt": "2027-03-01T10:00:00.000Z"
}
```

### GET acciones

`GET /api/v1/alerts/{id}/actions` · `students:view` · `page`, `limit`. 200, 400, 401, 403, 404, 429. Página `{data, meta}`, más antiguas primero.

### POST accion

`POST /api/v1/alerts/{id}/actions` · `students:manage` · `description` (trim, 1-1000), `assigneeId?`, `dueDate?` (`YYYY-MM-DD`). 201, 400, 401, 403, 404, 409, 429.

```json
{ "description": "Llamar al estudiante", "dueDate": "2027-03-15" }
```

### PATCH accion

`PATCH /api/v1/alerts/{id}/actions/{actionId}` · `students:manage` · al menos uno de `description`, `assigneeId` (o `null`), `dueDate` (o `null`), `status` (`OPEN|CLOSED`). 200, 400, 401, 403, 404, 429.

```json
{ "status": "CLOSED" }
```

### GET tablero

`GET /api/v1/alert-actions` · `students:view` · `page`, `limit`, `iesId?`, `status?` (`OPEN`), `overdue?` (`"true"|"false"`). 200, 400, 401, 403, 404, 429. Orden: `dueDate` ascendente (sin fecha al final), creación, id.

## Reglas de negocio

| ID         | Regla                                                                                                | Código                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| BR-MON-037 | Solo se crean acciones en alertas `OPEN`.                                                            | [`alert-actions.service.ts:71`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L71)           |
| BR-MON-038 | El responsable debe ser un usuario `ACTIVE` `ADMIN` o `IES_OPERATOR` de la IES de la alerta.         | [`prisma-alert-action.dao.ts:136`](../../../app/src/modules/alert-actions/dao/prisma-alert-action.dao.ts#L136) |
| BR-MON-039 | `CLOSED` fija `completedAt`; volver a `OPEN` lo borra.                                               | [`alert-actions.service.ts:145`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L145)         |
| BR-MON-040 | Crear y actualizar acciones se audita en la misma transacción (`STATUS_CHANGE` si cambia el estado). | [`alert-actions.service.ts:113`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L113)         |
| BR-MON-041 | Una acción está vencida si está `OPEN` y su fecha límite es anterior a hoy en Colombia.              | [`alert-action.mapper.ts:25`](../../../app/src/modules/alert-actions/mapper/alert-action.mapper.ts#L25)        |

## Componentes involucrados

[`alert-actions.controller.ts`](../../../app/src/modules/alert-actions/alert-actions.controller.ts), [`alert-actions.service.ts`](../../../app/src/modules/alert-actions/alert-actions.service.ts), [`prisma-alert-action.dao.ts`](../../../app/src/modules/alert-actions/dao/prisma-alert-action.dao.ts) (registrada en [`alert-actions.module.ts:11`](../../../app/src/modules/alert-actions/alert-actions.module.ts#L11)), [`alert-action.mapper.ts`](../../../app/src/modules/alert-actions/mapper/alert-action.mapper.ts), [`alert-action.schema.ts`](../../../app/src/modules/alert-actions/schemas/alert-action.schema.ts).

## Seguridad

JWT, permiso, alcance por IES. Auditoría `alert_actions` en la misma transacción; el texto libre de `description` queda en el registro permanente (F-MON-012). Sin control de versión en PATCH.

## Persistencia

`<ies>.alert_actions` (FK a `alerts` con `ON DELETE RESTRICT`), `public.user` (responsable), `public.v_alerts`, `v_beneficiaries`, `v_alert_actions`, `public.audit_logs`. La comprobación de alerta abierta ocurre fuera de la transacción (F-MON-011).

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A0(["ADMIN"])
  A1(["SUPERVISOR"])
  A2(["IES_OPERATOR"])
  UC151["UC-151 Listar acciones de una alerta"]
  A0 --> UC151
  A1 --> UC151
  A2 --> UC151
  UC152["UC-152 Registrar una acción de seguimiento"]
  A0 --> UC152
  A2 --> UC152
  UC153["UC-153 Actualizar o completar una acción"]
  A0 --> UC153
  A2 --> UC153
  UC154["UC-154 Consultar el tablero de acciones"]
  A0 --> UC154
  A1 --> UC154
  A2 --> UC154
```

### Secuencia de la ruta feliz

```mermaid
sequenceDiagram
  actor O as Operador
  participant C as AlertActionsController
  participant S as AlertActionsService
  participant D as PrismaAlertActionDao
  participant A as AuditLogger
  O->>C: POST accion
  C->>S: create
  S->>D: findAlert
  S->>S: assertIesAccess
  S->>D: canBeAssigned
  S->>D: create en tx
  S->>A: record en tx
  S-->>O: 201
```

### Actividad

```mermaid
flowchart TD
  A["POST accion"] --> B{"Alerta existe y en alcance?"}
  B -- "No" --> N["404"]
  B --> C{"Alerta OPEN?"}
  C -- "No" --> E["409"]
  C --> D{"Responsable válido?"}
  D -- "No" --> F["400"]
  D --> G["Crear y auditar"]
  G --> H["201"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> OPEN
  OPEN --> CLOSED: completar
  CLOSED --> OPEN: reabrir
```

## Pruebas

Existentes: [`alert-actions.service.spec.ts`](../../../app/src/modules/alert-actions/alert-actions.service.spec.ts) (404, 409, responsable, completar), [`alerts.integration-spec.ts:237`](../../../app/test/alerts.integration-spec.ts#L237) (acciones, tablero vencidas, aislamiento, auditoría).

No cubierto: rutas HTTP (permisos, CSRF, validación), PATCH sobre alerta cerrada, reapertura, orden del tablero.

## Trazabilidad

| Comportamiento | Archivo                                                                                                        | Clase o función              | Evidencia         |
| -------------- | -------------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------- |
| Alta           | [`alert-actions.service.ts:65`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L65)           | `AlertActionsService.create` | spec, integración |
| Completar      | [`alert-actions.service.ts:146`](../../../app/src/modules/alert-actions/alert-actions.service.ts#L146)         | `toChanges`                  | spec              |
| Tablero        | [`prisma-alert-action.dao.ts:106`](../../../app/src/modules/alert-actions/dao/prisma-alert-action.dao.ts#L106) | `board`                      | integración       |
