# Apertura, cierre y reapertura de periodos

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor                                     |
| ------------ | ----------------------------------------- |
| Casos de uso | UC-032, UC-033, UC-034                    |
| Nombre       | Apertura, cierre y reapertura de periodos |
| Dominio      | institutions                              |
| Estado       | Implementado                              |

## Objetivo

Controlar el ciclo de vida global de un periodo.

## Actores

ADMIN.

## Precondiciones

El periodo está en el estado de origen de la transición.

## Disparador

`POST /api/v1/academic-periods/{id}/open|close|reopen`.

## Ruta feliz

1. CSRF, autenticación, rate limit y permiso: `ies:configure` (abrir), `period-closure:approve` (cerrar), `period:reopen` (reabrir) ([`academic-periods.controller.ts:201`](../../../app/src/modules/academic-periods/academic-periods.controller.ts#L201)).
2. Transacción: lee el periodo y comprueba el estado ([`period-lifecycle.service.ts:123`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L123)).
3. Reapertura: exige `gradeDeadline` futuro y calendario coherente; aplica `gradeDeadline` y `endDate` ([`period-lifecycle.service.ts:90`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L90)).
4. Actualiza el estado y audita (`STATUS_CHANGE` o `PERIOD_REOPEN`).
5. Tras el commit, abrir publica `academic-period.opened` y cerrar `academic-period.closed` (bus en proceso).
6. Efectos: registros de seguimiento ([`tracking-events.listener.ts:48`](../../../app/src/modules/academic-tracking/listeners/tracking-events.listener.ts#L48)) y avisos de plazo a operadores ([`period-deadline-notifier.ts:27`](../../../app/src/modules/notifications/period-deadline-notifier.ts#L27)) al abrir; evaluaciones de promoción al cerrar ([`promotion-events.listener.ts:32`](../../../app/src/modules/promotions/listeners/promotion-events.listener.ts#L32)). Al cerrar, un disparador de base de datos encola el riesgo final ([`20261220120000_risk_engine/migration.sql:55`](../../../app/prisma/migrations/20261220120000_risk_engine/migration.sql#L55)).
7. Responde `200`.

## Flujos alternativos

- `close` admite cuerpo vacío.
- Los fallos de los suscriptores se registran en el log y no afectan a la respuesta ([`in-process-event-publisher.ts:28`](../../../app/src/common/ports/in-process-event-publisher.ts#L28)).
- Reabrir no publica evento ni modifica las filas de `period_ies_configs`.

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                                                    | Condición y origen                                                                                                                                                                                                                                |
| ---- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400  | Lista de mensajes de validación Zod                        | Entrada que no cumple `identifierSchema`, `closePeriodSchema`, `reopenPeriodSchema`                                                                                                                                                               |
| 400  | gradeDeadline must be in the future.                       | [`period-lifecycle.service.ts:103`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L103)                                                                                                                          |
| 400  | Mensajes de coherencia de calendario.                      | [`period-lifecycle.service.ts:106`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L106)                                                                                                                          |
| 401  | Unauthorized                                               | Sin token o sesión inválida                                                                                                                                                                                                                       |
| 403  | Forbidden                                                  | El rol no tiene el permiso ([`academic-periods.controller.ts:203`](../../../app/src/modules/academic-periods/academic-periods.controller.ts#L203))                                                                                                |
| 403  | Invalid or missing CSRF token (`code: INVALID_CSRF_TOKEN`) | Escritura sin token CSRF válido ([`csrf.ts:101`](../../../app/src/config/csrf.ts#L101))                                                                                                                                                           |
| 404  | Academic period "…" does not exist.                        | [`academic-periods.service.ts:117`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L117)                                                                                                                          |
| 409  | The period must be … to become … (current status: …).      | [`period-lifecycle.service.ts:131`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L131) y [`period-lifecycle.service.ts:99`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L99) |
| 429  | ThrottlerException: Too Many Requests                      | Se supera el límite de peticiones                                                                                                                                                                                                                 |

## Postcondiciones

Estado actualizado y auditado; eventos entregados a los suscriptores del proceso.

## Contrato de API

Headers: `Authorization: Bearer <token>`; en escrituras además `X-CSRF-Token: <token>` y las cookies CSRF firmadas (`csrf_client`, `csrf_token`; con prefijo `__Host-` en producción). Path `id`. Sin query. Respuesta `200`: periodo, p. ej.

```json
{
  "id": "33333333-3333-4333-8333-333333333333",
  "code": "2027-01",
  "startDate": "2027-01-15T05:00:00.000Z",
  "endDate": "2027-06-11T04:59:59.999Z",
  "gradeDeadline": "2027-06-16T04:59:59.999Z",
  "gradeCutoffWindows": [],
  "selfReportWindows": [
    {
      "name": "Marzo",
      "startDate": "2027-03-01T05:00:00.000Z",
      "endDate": "2027-04-01T04:59:59.999Z"
    }
  ],
  "status": "SCHEDULED",
  "createdAt": "2027-01-10T15:00:00.000Z",
  "updatedAt": "2027-01-10T15:00:00.000Z"
}
```

### `POST /api/v1/academic-periods/{id}/open`

Sin cuerpo definido. Permiso `ies:configure`. Códigos: 200, 400, 401, 403, 404, 409, 429.

### `POST /api/v1/academic-periods/{id}/close`

Cuerpo opcional estricto `{ "reason": "Fin de semestre" }` (1-500 o `null`). Permiso `period-closure:approve`. Mismos códigos.

### `POST /api/v1/academic-periods/{id}/reopen`

Cuerpo estricto: `reason` (1-500, obligatorio), `gradeDeadline` (fecha, obligatorio, futuro), `endDate` (opcional). Permiso `period:reopen`.

```json
{
  "reason": "Corrección de notas",
  "gradeDeadline": "2027-07-15",
  "endDate": "2027-07-10"
}
```

Mismos códigos.

## Reglas de negocio

- **BR-INS-24**: Transiciones de estado: SCHEDULED a OPEN, OPEN a CLOSED, CLOSED a OPEN; cualquier otra es 409 ([`period-lifecycle.service.ts:123`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L123)).
- **BR-INS-25**: Reabrir exige motivo, `gradeDeadline` futuro y calendario coherente ([`period-lifecycle.service.ts:90`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L90)).
- **BR-INS-17**: Calendario coherente: startDate < endDate < gradeDeadline y cada ventana dentro del periodo ([`period-calendar.ts:49`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L49)).
- **BR-INS-18**: Fechas sin hora se interpretan en UTC-05:00: inicio del día para inicios, fin del día para límites ([`date.schema.ts:19`](../../../app/src/common/schemas/date.schema.ts#L19)).

## Componentes involucrados

`PeriodLifecycleService`, `AcademicPeriodsService`, `PrismaAcademicPeriodDao`, `AuditLogger`, `EventPublisher` (`InProcessEventPublisher`, [`common.module.ts:10`](../../../app/src/common/common.module.ts#L10)).

## Seguridad

- **Autenticación y controles de entrada:** Guardas globales: CSRF de doble envío (`X-CSRF-Token` y cookies firmadas; el middleware no exime rutas con Bearer: [`app.setup.ts:82`](../../../app/src/app.setup.ts#L82), [`csrf.ts:36`](../../../app/src/config/csrf.ts#L36)), autenticación (JWT + sesión), rate limit (100 peticiones por segundo por cuenta y ruta: [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)) y permiso `ies:configure | period-closure:approve | period:reopen` ([`index.ts:49`](../../../app/src/common/enums/index.ts#L49)). Deny-by-default: toda ruta declara permiso o `@Can.Anyone()`.
- **Autorización y permiso:** Un permiso distinto por transición.
- **Roles:** ADMIN (los tres permisos solo los tiene ADMIN).
- **Alcance:** Global.
- **Validaciones:** Estado de origen; motivo y fechas al reabrir.
- **Abuso:** Rate limit global.
- **Auditoría:** `STATUS_CHANGE` (motivo opcional al cerrar) y `PERIOD_REOPEN` (motivo obligatorio).
- **Riesgos:** Sin bloqueo entre lectura y escritura del estado (F-INS-06); eventos no durables (F-INS-08); no hay forma de deshacer un cierre individual de IES (F-INS-02).

## Persistencia

`public.academic_periods` y `public.audit_logs` en una transacción; `risk_jobs` por disparador. La actualización de la fila bloquea frente a escrituras que tomen el periodo con `FOR SHARE`, pero la comprobación de estado se hace sin bloqueo previo.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["ADMIN"]
  A --> U0(["Abrir periodo"])
  A --> U1(["Cerrar periodo"])
  A --> U2(["Reabrir periodo"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  actor A as Admin
  participant S as PeriodLifecycleService
  participant DB as PostgreSQL
  participant E as EventPublisher
  A->>S: POST open
  S->>DB: leer y validar estado
  S->>DB: actualizar y auditar
  S->>E: academic-period.opened
  S-->>A: 200 periodo
```

### Actividad

```mermaid
flowchart TD
  X["Transición"] --> E{"Periodo existe"}
  E -- no --> N["404"]
  E -- si --> S{"Estado de origen"}
  S -- no --> C["409"]
  S -- si --> U["Actualizar, auditar, publicar"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED
  SCHEDULED --> OPEN: open
  OPEN --> CLOSED: close
  CLOSED --> OPEN: reopen
```

## Pruebas

**Existentes:** `periods.spec.ts` (evento al abrir, cierre y reapertura, estados erróneos, fechas), `academic-periods.e2e-spec.ts`.

**No cubierto:** Evento `academic-period.closed`, concurrencia de transiciones, disparador de riesgo.

**Recomendadas:** Integración de transiciones concurrentes.

## Trazabilidad

| Comportamiento       | Archivo                                                                                                                  | Clase o función | Evidencia           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------- | ------------------- |
| Validación de estado | [`period-lifecycle.service.ts:130`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L130) | `transition`    | 409                 |
| Reapertura           | [`period-lifecycle.service.ts:102`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L102) | `reopen`        | fecha futura        |
| Evento de cierre     | [`period-lifecycle.service.ts:86`](../../../app/src/modules/academic-periods/services/period-lifecycle.service.ts#L86)   | `close`         | tras la transacción |
