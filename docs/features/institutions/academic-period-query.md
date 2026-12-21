# Consulta de periodos y de su configuración por IES

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor                                              |
| ------------ | -------------------------------------------------- |
| Casos de uso | UC-031, UC-035                                     |
| Nombre       | Consulta de periodos y de su configuración por IES |
| Dominio      | institutions                                       |
| Estado       | Implementado                                       |

## Objetivo

Consultar periodos (con los cortes aplicables a la IES del usuario) y las prórrogas, solicitudes y cierres por IES.

## Actores

ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT.

## Precondiciones

Usuario autenticado.

## Disparador

Los cuatro `GET` de `/api/v1/academic-periods`.

## Ruta feliz

1. Autenticación y rate limit; `@Can.Anyone()` ([`academic-periods.controller.ts:97`](../../../app/src/modules/academic-periods/academic-periods.controller.ts#L97)).
2. Zod valida query o path.
3. Periodos: filtra por `status` y código, ordena por `startDate` descendente e id ([`prisma-academic-period.dao.ts:109`](../../../app/src/modules/academic-periods/dao/prisma-academic-period.dao.ts#L109)).
4. Para usuarios no globales, `forUser` sustituye `gradeCutoffWindows` por los cortes resueltos para su IES ([`academic-periods.service.ts:88`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L88), [`period-calendar.ts:113`](../../../app/src/modules/academic-periods/rules/period-calendar.ts#L113)).
5. Configuraciones: comprueba el periodo; lista por antigüedad con `pendingClosure` opcional ([`period-ies-query.service.ts:28`](../../../app/src/modules/academic-periods/services/period-ies-query.service.ts#L28)).
6. Detalle por IES: alcance, periodo y fila; si no hay fila responde 404 ([`period-ies-query.service.ts:45`](../../../app/src/modules/academic-periods/services/period-ies-query.service.ts#L45)).

## Flujos alternativos

- Usuario no global sin `iesId`: sin cortes.
- Sin modelos asignados a la IES se devuelven solo los cortes comunes.
- STUDENT: lista de configuraciones vacía.

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                                                             | Condición y origen                                                                                                                            |
| ---- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| 400  | Lista de mensajes de validación Zod                                 | Entrada que no cumple los esquemas de consulta                                                                                                |
| 401  | Unauthorized                                                        | Sin token o sesión inválida                                                                                                                   |
| 404  | Academic period "…" does not exist.                                 | [`academic-periods.service.ts:117`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L117)                      |
| 404  | Not Found                                                           | IES fuera de alcance ([`period-ies-query.service.ts:46`](../../../app/src/modules/academic-periods/services/period-ies-query.service.ts#L46)) |
| 404  | IES "…" has no settings in period "…"; it uses the period defaults. | [`period-ies-query.service.ts:51`](../../../app/src/modules/academic-periods/services/period-ies-query.service.ts#L51)                        |
| 429  | ThrottlerException: Too Many Requests                               | Se supera el límite de peticiones                                                                                                             |

## Postcondiciones

Sin cambios de estado.

## Contrato de API

Headers: `Authorization: Bearer <token>`.

### `GET /api/v1/academic-periods`

Query: `page` (1), `limit` (20, máx. 100), `status` (`SCHEDULED`, `OPEN`, `CLOSED`), `search` (1-150, parte del código). `200`: `{ "data": [periodo], "meta": {...} }`. Códigos: 200, 400, 401, 429.

### `GET /api/v1/academic-periods/{id}`

`200`:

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

Códigos: 200, 400, 401, 404, 429.

### `GET /api/v1/academic-periods/{periodId}/ies`

Query: `page`, `limit`, `pendingClosure` (`true` o `false`). `true`: solicitud hecha y no cerrada; `false`: el complemento. `200`: página de configuraciones. Códigos: 200, 400, 401, 404, 429.

### `GET /api/v1/academic-periods/{periodId}/ies/{iesId}`

`200`:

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

Códigos: 200, 400, 401, 404, 429.

`docs/openapi.json` declara 403 en estas rutas (decorador de clase), aunque ninguna exige permiso.

## Reglas de negocio

- **BR-INS-23**: Usuarios no globales solo ven los cortes resueltos para su IES (override de IES, default del modelo, default común) ([`academic-periods.service.ts:88`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L88)).
- **BR-INS-31**: Visibilidad de configuraciones por IES: global todas, operador la suya, estudiante ninguna; sin fila, 404 en detalle ([`period-ies-query.service.ts:28`](../../../app/src/modules/academic-periods/services/period-ies-query.service.ts#L28)).

## Componentes involucrados

`AcademicPeriodsController`, `AcademicPeriodsService`, `PeriodIesQueryService`, `PrismaAcademicPeriodDao`, `PrismaPeriodIesConfigDao`, `ScopeService`.

## Seguridad

- **Autenticación y controles de entrada:** Guardas globales: autenticación (JWT + sesión), rate limit (100 peticiones por segundo, por cuenta y por ruta: [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8), [`client-throttler.guard.ts:7`](../../../app/src/common/guards/client-throttler.guard.ts#L7)). La ruta declara `@Can.Anyone()` (basta estar autenticado). CSRF no aplica a `GET`.
- **Autorización y permiso:** `@Can.Anyone()` más alcance.
- **Roles:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT.
- **Alcance:** Periodos visibles para todos; cortes y configuraciones limitados a la IES.
- **Validaciones:** Zod estricto.
- **Abuso:** `limit` máx. 100. Para usuarios no globales, `calendarModels` se consulta por cada periodo con cortes por modelo.
- **Auditoría:** No se auditan lecturas.
- **Riesgos:** `closureRequestedById` expone un id de usuario a quien ve la configuración (global u operador de esa IES).

## Persistencia

Lectura de `academic_periods`, `period_ies_configs`, `ies_grading_models` y componentes del modelo ([`prisma-academic-period.dao.ts:51`](../../../app/src/modules/academic-periods/dao/prisma-academic-period.dao.ts#L51)).

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["Usuario autenticado"]
  A --> U0(["Listar periodos"])
  A --> U1(["Ver periodo"])
  A --> U2(["Ver configuraciones por IES"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  actor U as Usuario
  participant S as AcademicPeriodsService
  participant DB as PostgreSQL
  U->>S: GET /api/v1/academic-periods/id
  S->>DB: leer periodo
  S->>DB: leer modelos de la IES
  S-->>U: 200 periodo filtrado
```

### Actividad

```mermaid
flowchart TD
  X["Consulta de periodo"] --> G{"Alcance global"}
  G -- si --> R["Calendario completo"]
  G -- no --> F["Cortes resueltos para su IES"]
```

Diagrama de estados: no aplica, la funcionalidad no tiene ciclo de vida propio.

## Pruebas

**Existentes:** `periods.spec.ts` (filtros, calendarios por IES), `period-ies-query.service.spec.ts`, `academic-periods.e2e-spec.ts`.

**No cubierto:** Lectura por STUDENT por HTTP; `calendarModels` real.

**Recomendadas:** Integración de resolución de cortes con modelos asignados.

## Trazabilidad

| Comportamiento    | Archivo                                                                                                                   | Clase o función | Evidencia              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------- | ---------------------- |
| Cortes por IES    | [`academic-periods.service.ts:88`](../../../app/src/modules/academic-periods/services/academic-periods.service.ts#L88)    | `forUser`       | sustituye ventanas     |
| Pendientes        | [`prisma-period-ies-config.dao.ts:64`](../../../app/src/modules/academic-periods/dao/prisma-period-ies-config.dao.ts#L64) | `pendingFilter` | solicitud y no cerrada |
| Sin configuración | [`period-ies-query.service.ts:49`](../../../app/src/modules/academic-periods/services/period-ies-query.service.ts#L49)    | `findOne`       | 404                    |
