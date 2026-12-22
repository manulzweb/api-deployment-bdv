# Registro y edición de periodos académicos

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor                                     |
| ------------ | ----------------------------------------- |
| Casos de uso | UC-029, UC-030                            |
| Nombre       | Registro y edición de periodos académicos |
| Dominio      | institutions                              |
| Estado       | Implementado                              |

## Objetivo

Definir y corregir el calendario de un periodo común a todas las IES: fechas, cortes y ventanas de autorreporte.

## Actores

ADMIN.

## Precondiciones

Para editar: el periodo existe.

## Disparador

`POST /api/v1/academic-periods`, `PATCH /api/v1/academic-periods/{id}`.

## Ruta feliz

1. CSRF, autenticación, rate limit y `ies:configure` ([`academic-periods.controller.ts:78`](../../../app/src/modules/academic-periods/academic-periods.controller.ts#L78)).
2. Zod valida y convierte fechas ([`create-period.schema.ts:26`](../../../app/src/modules/academic-periods/schemas/create-period.schema.ts#L26)).
3. Alta: valida coherencia antes de abrir la transacción; dentro comprueba código y referencias de cortes, inserta como `SCHEDULED` y audita `CREATE` ([`academic-periods.service.ts:43`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L43)).
4. Edición: lee; bloquea campos de calendario si está `CLOSED`; si cambia algo distinto de `code` valida el calendario resultante; comprueba referencias, ventanas con respuestas y código; actualiza y audita `UPDATE` ([`academic-periods.service.ts:123`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L123)).
5. Responde `201` o `200`.

## Flujos alternativos

- Editar solo `code` no revalida el calendario y está permitido en `CLOSED`.
- Se puede editar el calendario de un periodo `OPEN`, incluso con `gradeDeadline` pasado.
- Las referencias a modelos e IES solo se comprueban si alguna ventana trae `modelId`.

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                                                                                          | Condición y origen                                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 400  | Lista de mensajes de validación Zod                                                              | Entrada que no cumple los esquemas de periodo                                                                                                    |
| 400  | startDate must be before endDate. / gradeDeadline must be after endDate.                         | [`period-calendar.ts:53`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L53)                                                |
| 400  | Only grade cutoffs support institution or model overrides.                                       | [`period-calendar.ts:59`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L59)                                                |
| 400  | A cutoff override requires a model and a cutoff order. / Duplicate cutoff in the same calendar.  | [`period-calendar.ts:77`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L77)                                                |
| 400  | … must start before it ends and fit within the period.                                           | [`period-calendar.ts:98`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L98)                                                |
| 400  | Reglas de ventanas de autorreporte (mes, nombre, solape).                                        | [`period-calendar.ts:20`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L20)                                                |
| 400  | Each cutoff must reference an existing cutoff model and, for overrides, an existing institution. | [`academic-periods.service.ts:194`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L194)                         |
| 401  | Unauthorized                                                                                     | Sin token o sesión inválida                                                                                                                      |
| 403  | Forbidden                                                                                        | El rol no tiene el permiso ([`academic-periods.controller.ts:79`](../../../app/src/modules/academic-periods/academic-periods.controller.ts#L79)) |
| 403  | Invalid or missing CSRF token (`code: INVALID_CSRF_TOKEN`)                                       | Escritura sin token CSRF válido ([`csrf.ts:101`](../../../app/src/config/csrf.ts#L101))                                                          |
| 404  | Academic period "…" does not exist.                                                              | [`academic-periods.service.ts:117`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L117)                         |
| 409  | An academic period with code "…" already exists.                                                 | [`academic-periods.service.ts:207`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L207)                         |
| 409  | The dates of a CLOSED period cannot be edited until it is reopened.                              | [`academic-periods.service.ts:222`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L222)                         |
| 409  | Self-report windows with answers cannot be renamed or removed: ….                                | [`academic-periods.service.ts:177`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L177)                         |
| 429  | ThrottlerException: Too Many Requests                                                            | Se supera el límite de peticiones                                                                                                                |

## Postcondiciones

Periodo persistido y auditado; el estado no cambia por edición.

## Contrato de API

Headers: `Authorization: Bearer <token>`; en escrituras además `X-CSRF-Token: <token>` y las cookies CSRF firmadas (`csrf_client`, `csrf_token`; con prefijo `__Host-` en producción).

### `POST /api/v1/academic-periods`

| Campo                | Restricciones                                      | Obligatorio al crear |
| -------------------- | -------------------------------------------------- | -------------------- |
| `code`               | string, trim, 1-30                                 | sí                   |
| `startDate`          | ISO 8601 con zona o fecha (inicio del día, -05:00) | sí                   |
| `endDate`            | ISO 8601 o fecha (fin del día)                     | sí                   |
| `gradeDeadline`      | igual que `endDate`                                | sí                   |
| `gradeCutoffWindows` | arreglo de ventanas                                | no (`[]`)            |
| `selfReportWindows`  | arreglo de ventanas                                | no (`[]`)            |

Ventana (objeto estricto): `startDate`, `endDate` obligatorias; `name` (1-150; en autorreportes obligatorio y máx. 50), `modelId` e `iesId` (1-100, solo cortes), `cutoffOrder` (entero >= 1).

```json
{
  "code": "2027-01",
  "startDate": "2027-01-15",
  "endDate": "2027-06-10",
  "gradeDeadline": "2027-06-15",
  "selfReportWindows": [
    { "name": "Marzo", "startDate": "2027-03-01", "endDate": "2027-03-31" }
  ]
}
```

Respuesta `201` con `Location`:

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

Códigos: 201, 400, 401, 403, 409, 429.

### `PATCH /api/v1/academic-periods/{id}`

Mismos campos, todos opcionales (al menos uno), más `reason` (1-500 o `null`). `status` se rechaza. Cada arreglo enviado reemplaza el anterior.

```json
{ "gradeDeadline": "2027-06-20", "reason": "Ajuste de calendario" }
```

Respuesta `200`: periodo. Códigos: 200, 400, 401, 403, 404, 409, 429.

## Reglas de negocio

- **BR-INS-16**: Un periodo nace SCHEDULED y su código es único sin distinguir mayúsculas ([`academic-periods.service.ts:43`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L43)).
- **BR-INS-17**: Calendario coherente: startDate < endDate < gradeDeadline y cada ventana dentro del periodo ([`period-calendar.ts:49`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L49)).
- **BR-INS-18**: Fechas sin hora se interpretan en UTC-05:00: inicio del día para inicios, fin del día para límites ([`date.schema.ts:19`](../../../app/src/common/schemas/date.schema.ts#L19)).
- **BR-INS-19**: Ventanas de autorreporte: dentro de un mismo mes de marzo, junio, septiembre o diciembre (Bogotá), nombre único de máx. 50, sin solaparse y sin `modelId`/`iesId` ([`period-calendar.ts:20`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L20)).
- **BR-INS-20**: Cortes: override por IES exige modelo y orden; no se repite (modelo, IES, orden); los modelos referenciados deben ser CUTOFFS y las IES existir ([`period-calendar.ts:69`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L69)).
- **BR-INS-21**: En un periodo CLOSED solo se puede editar el código ([`academic-periods.service.ts:213`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L213)).
- **BR-INS-22**: No se puede renombrar ni quitar una ventana de autorreporte que ya tiene respuestas ([`academic-periods.service.ts:164`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L164)).

## Componentes involucrados

`AcademicPeriodsController`, `AcademicPeriodsService`, `PrismaAcademicPeriodDao` (persistencia real, [`academic-periods.module.ts:22`](../../../app/src/modules/academic-periods/academic-periods.module.ts#L22)), `period-calendar.ts`, `PeriodMapper`, `AuditLogger`.

## Seguridad

- **Autenticación y controles de entrada:** Guardas globales: CSRF de doble envío (`X-CSRF-Token` y cookies firmadas; el middleware no exime rutas con Bearer: [`app.setup.ts:82`](../../../app/src/app.setup.ts#L82), [`csrf.ts:36`](../../../app/src/config/csrf.ts#L36)), autenticación (JWT + sesión), rate limit (100 peticiones por segundo por cuenta y ruta: [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)) y permiso `ies:configure` ([`index.ts:49`](../../../app/src/common/enums/index.ts#L49)). Deny-by-default: toda ruta declara permiso o `@Can.Anyone()`.
- **Autorización y permiso:** `ies:configure`.
- **Roles:** ADMIN.
- **Alcance:** Global.
- **Validaciones:** Zod estricto y reglas de calendario; el JSON persistido se revalida al leer ([`stored-date-windows.schema.ts:14`](../../../app/src/modules/academic-periods/dao/stored-date-windows.schema.ts#L14)).
- **Abuso:** Los arreglos de ventanas no tienen longitud máxima.
- **Auditoría:** `CREATE`/`UPDATE`, entidad `academic_periods`, `reason` opcional.
- **Riesgos:** Edición de fechas de un periodo abierto sin las exigencias de la reapertura (F-INS-10).

## Persistencia

`public.academic_periods` (JSON `grade_cutoff_windows`, `self_report_windows`; `code` único; `CHECK end_date > start_date`, `grade_deadline > start_date` y disparador `grade_deadline > end_date`, [`20261217010000_period_grade_deadline/migration.sql:6`](../../../app/prisma/migrations/20261217010000_period_grade_deadline/migration.sql#L6)); lecturas de `grading_models`, `ies`, vista `v_self_reports` ([`prisma-academic-period.dao.ts:129`](../../../app/src/modules/academic-periods/dao/prisma-academic-period.dao.ts#L129)). Sin bloqueo de fila al editar.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["ADMIN"]
  A --> U0(["Registrar periodo"])
  A --> U1(["Editar periodo"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  actor A as Admin
  participant S as AcademicPeriodsService
  participant DB as PostgreSQL
  A->>S: POST /api/v1/academic-periods
  S->>S: assertCoherentCalendar
  S->>DB: comprobar codigo y referencias
  S->>DB: insertar SCHEDULED
  S->>DB: auditar
  S-->>A: 201 periodo
```

### Actividad

```mermaid
flowchart TD
  X["Alta o edición"] --> C{"Calendario coherente"}
  C -- no --> E["400"]
  C -- si --> K{"Código libre"}
  K -- no --> F["409"]
  K -- si --> P["Guardar y auditar"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> SCHEDULED
```

## Pruebas

**Existentes:** `periods.spec.ts`, `period-calendar.spec.ts`, `academic-periods.e2e-spec.ts`, `prisma-academic-period.dao.spec.ts`, `period.mapper.spec.ts`.

**No cubierto:** `hasCalendarTargets` y `answeredSelfReportWindows` contra PostgreSQL; carrera de códigos.

**Recomendadas:** Integración del DAO para referencias y vista de autorreportes.

## Trazabilidad

| Comportamiento    | Archivo                                                                                                                  | Clase o función            | Evidencia      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------- | -------------- |
| Alta SCHEDULED    | [`academic-periods.service.ts:48`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L48)   | `create`                   | estado inicial |
| Bloqueo en CLOSED | [`academic-periods.service.ts:213`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L213) | `assertCalendarIsEditable` | 409            |
| Coherencia        | [`period-calendar.ts:49`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L49)                        | `assertCoherentCalendar`   | 400            |
