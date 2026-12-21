# Prórroga del plazo de notas por IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor                               |
| ------------ | ----------------------------------- |
| Casos de uso | UC-036                              |
| Nombre       | Prórroga del plazo de notas por IES |
| Dominio      | institutions                        |
| Estado       | Implementado                        |

## Objetivo

Dar a una IES más tiempo para registrar notas en un periodo.

## Actores

ADMIN.

## Precondiciones

Periodo no `CLOSED` e IES sin cierre en él.

## Disparador

`POST /api/v1/academic-periods/{periodId}/ies/{iesId}/extend-deadline`.

## Ruta feliz

1. CSRF, autenticación, rate limit y `ies:configure` ([`academic-periods.controller.ts:265`](../../../app/src/modules/academic-periods/academic-periods.controller.ts#L265)).
2. Zod: `newDeadline` y `reason`.
3. Transacción: comprueba IES, periodo y configuración ([`period-ies.service.ts:215`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L215)).
4. Valida estado, cierre y que la fecha supere el plazo efectivo ([`period-ies.service.ts:62`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L62)).
5. `upsert` de `extendedDeadline` y `extensionReason`; audita `UPDATE`.
6. Responde `200`. `canWriteGrades` aplica el plazo efectivo ([`period-ies.service.ts:193`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L193)).

## Flujos alternativos

- Permitida en `SCHEDULED` y `OPEN`.
- Nueva prórroga sobre una anterior: debe ser posterior.
- No se exige que la fecha sea futura.

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                                                              | Condición y origen                                                                                                                                 |
| ---- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400  | Lista de mensajes de validación Zod                                  | Entrada que no cumple `extendDeadlineSchema`                                                                                                       |
| 400  | newDeadline must be after the current deadline of the IES.           | [`period-ies.service.ts:77`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L77)                                         |
| 401  | Unauthorized                                                         | Sin token o sesión inválida                                                                                                                        |
| 403  | Forbidden                                                            | El rol no tiene el permiso ([`academic-periods.controller.ts:267`](../../../app/src/modules/academic-periods/academic-periods.controller.ts#L267)) |
| 403  | Invalid or missing CSRF token (`code: INVALID_CSRF_TOKEN`)           | Escritura sin token CSRF válido ([`csrf.ts:101`](../../../app/src/config/csrf.ts#L101))                                                            |
| 404  | IES "…" does not exist.                                              | [`period-ies.service.ts:220`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L220)                                       |
| 404  | Academic period "…" does not exist.                                  | [`academic-periods.service.ts:117`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L117)                           |
| 409  | The deadline of a CLOSED period cannot be extended; reopen it first. | [`period-ies.service.ts:71`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L71)                                         |
| 409  | The IES has already closed this period.                              | [`period-ies.service.ts:255`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L255)                                       |
| 429  | ThrottlerException: Too Many Requests                                | Se supera el límite de peticiones                                                                                                                  |

## Postcondiciones

Existe la fila `period_ies_configs` con la prórroga, auditada.

## Contrato de API

### `POST /api/v1/academic-periods/{periodId}/ies/{iesId}/extend-deadline`

Headers: `Authorization: Bearer <token>`; en escrituras además `X-CSRF-Token: <token>` y las cookies CSRF firmadas (`csrf_client`, `csrf_token`; con prefijo `__Host-` en producción). Cuerpo estricto: `newDeadline` (ISO 8601 o fecha, fin del día -05:00), `reason` (1-500), ambos obligatorios.

```json
{ "newDeadline": "2027-06-25", "reason": "Entrega tardía de actas" }
```

Respuesta `200`:

```json
{
  "id": "44444444-4444-4444-8444-444444444444",
  "periodId": "33333333-3333-4333-8333-333333333333",
  "iesId": "11111111-1111-4111-8111-111111111111",
  "extendedDeadline": "2027-06-26T04:59:59.999Z",
  "extensionReason": "Entrega tardía de actas",
  "closed": false,
  "closedAt": null,
  "closingReason": null,
  "closureRequestedAt": null,
  "closureRequestedById": null,
  "closureRequestReason": null,
  "createdAt": "2027-06-01T15:00:00.000Z",
  "updatedAt": "2027-06-01T15:00:00.000Z"
}
```

Códigos: 200, 400, 401, 403, 404, 409, 429.

## Reglas de negocio

- **BR-INS-26**: Plazo efectivo de una IES: la prórroga si es posterior al plazo ordinario; si no, el ordinario ([`effective-deadline.ts:7`](../../../app/src/modules/academic-periods/rules/effective-deadline.ts#L7)).
- **BR-INS-27**: La prórroga exige motivo, periodo no CLOSED, IES sin cierre y fecha posterior al plazo efectivo ([`period-ies.service.ts:62`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L62)).
- **BR-INS-18**: Fechas sin hora se interpretan en UTC-05:00: inicio del día para inicios, fin del día para límites ([`date.schema.ts:19`](../../../app/src/common/schemas/date.schema.ts#L19)).
- **BR-INS-32**: Una IES puede escribir notas solo si el periodo está OPEN, no cerró para ella y no venció su plazo efectivo ([`period-ies.service.ts:193`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L193)).

## Componentes involucrados

`PeriodIesService`, `PrismaPeriodIesConfigDao` ([`academic-periods.module.ts:26`](../../../app/src/modules/academic-periods/academic-periods.module.ts#L26)), `IesService.exists`, `effective-deadline.ts`, `AuditLogger`.

## Seguridad

- **Autenticación y controles de entrada:** Guardas globales: CSRF de doble envío (`X-CSRF-Token` y cookies firmadas; el middleware no exime rutas con Bearer: [`app.setup.ts:82`](../../../app/src/app.setup.ts#L82), [`csrf.ts:36`](../../../app/src/config/csrf.ts#L36)), autenticación (JWT + sesión), rate limit (100 peticiones por segundo por cuenta y ruta: [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)) y permiso `ies:configure` ([`index.ts:49`](../../../app/src/common/enums/index.ts#L49)). Deny-by-default: toda ruta declara permiso o `@Can.Anyone()`.
- **Autorización y permiso:** `ies:configure`.
- **Roles:** ADMIN.
- **Alcance:** Global (sin comprobación adicional de alcance).
- **Validaciones:** Fecha posterior, motivo obligatorio.
- **Abuso:** Rate limit global.
- **Auditoría:** `UPDATE`, entidad `period_ies_configs`, con `iesId` y motivo.
- **Riesgos:** No se bloquea la fila del periodo: un cierre simultáneo puede intercalarse (F-INS-06).

## Persistencia

`period_ies_configs` (único `period_id,ies_id`; `CHECK` motivo obligatorio si hay prórroga, [`20261212190000_program_data/migration.sql:307`](../../../app/prisma/migrations/20261212190000_program_data/migration.sql#L307)), `audit_logs`; transacción.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["ADMIN"]
  A --> U0(["Prorrogar plazo de una IES"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  actor A as Admin
  participant S as PeriodIesService
  participant DB as PostgreSQL
  A->>S: POST extend-deadline
  S->>DB: leer IES, periodo, configuracion
  S->>DB: upsert prorroga
  S->>DB: auditar
  S-->>A: 200 configuracion
```

### Actividad

```mermaid
flowchart TD
  X["Prórroga"] --> C{"Periodo CLOSED o IES cerrada"}
  C -- si --> E["409"]
  C -- no --> D{"Fecha posterior"}
  D -- no --> F["400"]
  D -- si --> U["Guardar y auditar"]
```

Diagrama de estados: no aplica, la funcionalidad no tiene ciclo de vida propio.

## Pruebas

**Existentes:** `periods.spec.ts` (solo esa IES, día completo, fecha posterior, periodo cerrado, IES inexistente), `academic-periods.e2e-spec.ts`, `ies-periods.integration-spec.ts` (upsert).

**No cubierto:** Prórroga en `SCHEDULED`; rol sin permiso en este endpoint.

**Recomendadas:** e2e 403 de operador.

## Trazabilidad

| Comportamiento | Archivo                                                                                                                   | Clase o función        | Evidencia       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------- |
| Plazo efectivo | [`effective-deadline.ts:7`](../../../app/src/modules/academic-periods/rules/effective-deadline.ts#L7)                     | `getEffectiveDeadline` | máximo          |
| Validaciones   | [`period-ies.service.ts:69`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L69)                | `extendDeadline`       | 409 y 400       |
| Persistencia   | [`prisma-period-ies-config.dao.ts:50`](../../../app/src/modules/academic-periods/dao/prisma-period-ies-config.dao.ts#L50) | `upsert`               | clave compuesta |
