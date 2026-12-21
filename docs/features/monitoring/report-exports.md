# Solicitud y descarga de informes

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-160](../../use-cases/monitoring/UC-160-request-report-export.md), [UC-161](../../use-cases/monitoring/UC-161-view-report-exports.md), [UC-162](../../use-cases/monitoring/UC-162-download-report.md)
- Nombre: Solicitud y descarga de informes
- Dominio: monitoring (reports)
- Estado: Implementado

## Objetivo

Solicitar, listar y descargar informes institucionales XLSX generados en segundo plano.

## Actores

ADMIN, SUPERVISOR, IES_OPERATOR.

## Precondiciones

Sesión válida; para descargar, exportación propia `READY` de menos de 24 h.

## Disparador

Peticiones a `/api/v1/report-exports`.

## Ruta feliz

1. `POST` con JWT, CSRF y permiso `export` ([`reports.controller.ts:58`](../../../app/src/modules/reports/reports.controller.ts#L58)).
2. Validación estricta de `reportType` y filtros.
3. Rechaza estudiantes; al operador le impone su IES ([`report-export-request.service.ts:26`](../../../app/src/modules/reports/services/report-export-request.service.ts#L26)).
4. Comprueba que periodo, IES, programa y beneficiario existan y sean coherentes ([`prisma-report-data.dao.ts:20`](../../../app/src/modules/reports/dao/prisma-report-data.dao.ts#L20)).
5. Inserta `PENDING` con `ON CONFLICT DO NOTHING` ([`prisma-report-export.dao.ts:43`](../../../app/src/modules/reports/dao/prisma-report-export.dao.ts#L43)).
6. Responde 201. La [generación](report-generation.md) envía el correo al terminar.
7. El usuario consulta el estado y descarga con `GET .../file`.

## Flujos alternativos

- Lista filtrable por `status`, más recientes primero.
- `fileUrl` solo cuando `READY`; puede quedar publicado hasta que el worker marque `EXPIRED`, pero la descarga ya responde 409.

## Flujos de excepción

Comunes a todos los endpoints de este documento ([`app.setup.ts:47`](../../../app/src/app.setup.ts#L47), prefijo `/api/v1`):

| HTTP | Condición                                                 | Mensaje / formato                                                                          | Origen                                                                                                                  |
| ---- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| 401  | Sin JWT válido, sesión o usuario inexistente              | formato por defecto de Nest                                                                | [`auth.module.ts:54`](../../../app/src/modules/auth/auth.module.ts#L54)                                                 |
| 403  | El rol no tiene el permiso (deny-by-default)              | formato por defecto de Nest                                                                | [`require-permission.decorator.ts:24`](../../../app/src/common/decorators/require-permission.decorator.ts#L24)          |
| 400  | Zod rechaza parámetro, query o cuerpo (objetos estrictos) | formato por defecto de Nest                                                                | [`app.setup.ts:55`](../../../app/src/app.setup.ts#L55)                                                                  |
| 429  | Más de 100 peticiones por segundo por usuario o IP        | formato del throttler                                                                      | [`throttle.ts:8`](../../../app/src/config/throttle.ts#L8)                                                               |
| 403  | Token CSRF ausente o inválido en POST/PATCH               | `{"statusCode":403,"code":"INVALID_CSRF_TOKEN","message":"Invalid or missing CSRF token"}` | [`csrf.ts:93`](../../../app/src/config/csrf.ts#L93)                                                                     |
| 403  | Usuario con alcance de estudiante                         | `Forbidden`                                                                                | [`report-export-request.service.ts:27`](../../../app/src/modules/reports/services/report-export-request.service.ts#L27) |
| 404  | IES ajena o referencia inexistente                        | `Not Found`                                                                                | [`report-export-request.service.ts:33`](../../../app/src/modules/reports/services/report-export-request.service.ts#L33) |
| 404  | Exportación ajena o inexistente                           | `Not Found`                                                                                | [`report-export-query.service.ts:35`](../../../app/src/modules/reports/services/report-export-query.service.ts#L35)     |
| 409  | Ya hay una activa                                         | `A report is already pending.`                                                             | [`report-export-request.service.ts:45`](../../../app/src/modules/reports/services/report-export-request.service.ts#L45) |
| 409  | Sin archivo (pendiente, fallida, vencida)                 | `Report unavailable.`                                                                      | [`report-export-query.service.ts:43`](../../../app/src/modules/reports/services/report-export-query.service.ts#L43)     |

## Postcondiciones

Exportación encolada. La descarga no modifica ni audita nada (F-MON-003).

## Contrato de API

Headers: `Authorization: Bearer <access-token>`; POST además `X-CSRF-Token` + cookies `csrf_client` y `csrf_token` (en producción con prefijo `__Host-`) ([`csrf.ts:30`](../../../app/src/config/csrf.ts#L30)).

Objeto exportación: `id`, `status` (`PENDING|RUNNING|READY|FAILED|EXPIRED`), `filters`, `rowCount`, `createdAt`, `finishedAt`, `fileUrl`.

### POST export

`POST /api/v1/report-exports` · `export` · 201, 400, 401, 403, 404, 409, 429. Cuerpo estricto: `reportType` (`COMPLIANCE|GRADES|RISK|CONDONATION_PLANS`), `periodId?`, `iesId?`, `beneficiaryId?`, `programId?`, `cohortYear?` (entero 1900-9999), `sex?` (`FEMALE|MALE|OTHER|NOT_REPORTED`).

```json
{ "reportType": "RISK", "periodId": "per-demo", "cohortYear": 2027 }
```

```json
{
  "id": "exp-1",
  "status": "PENDING",
  "filters": {
    "reportType": "RISK",
    "periodId": "per-demo",
    "cohortYear": 2027
  },
  "rowCount": null,
  "createdAt": "2027-03-01T10:00:00.000Z",
  "finishedAt": null,
  "fileUrl": null
}
```

### GET exports

`GET /api/v1/report-exports` · `export` · `page`, `limit`, `status?`. 200, 400, 401, 403, 429. Respuesta `{data, meta}`.

### GET export

`GET /api/v1/report-exports/{id}` · `export` · 200, 400, 401, 403, 404, 429.

### GET file

`GET /api/v1/report-exports/{id}/file` · `export` · 200, 400, 401, 403, 404, 409, 429. Respuesta binaria `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `Content-Disposition: attachment; filename="risk-2027-03-01.xlsx"` (fecha de solicitud en Colombia, [`report-export.mapper.ts:32`](../../../app/src/modules/reports/mapper/report-export.mapper.ts#L32)), `Cache-Control: private, no-store`.

## Reglas de negocio

| ID         | Regla                                                                                                              | Código                                                                                                                             |
| ---------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| BR-MON-051 | El operador exporta siempre su IES; una IES ajena o una referencia inexistente responde 404.                       | [`report-export-request.service.ts:26`](../../../app/src/modules/reports/services/report-export-request.service.ts#L26)            |
| BR-MON-052 | Un usuario solo puede tener una exportación `PENDING` o `RUNNING` (índice único parcial); la segunda responde 409. | [`20261221090000_report_exports/migration.sql:10`](../../../app/prisma/migrations/20261221090000_report_exports/migration.sql#L10) |
| BR-MON-053 | Solo ve y descarga una exportación el mismo usuario, con el mismo rol e IES.                                       | [`prisma-report-export.dao.ts:33`](../../../app/src/modules/reports/dao/prisma-report-export.dao.ts#L33)                           |
| BR-MON-054 | El archivo se descarga durante 24 h desde que terminó.                                                             | [`prisma-report-export.dao.ts:77`](../../../app/src/modules/reports/dao/prisma-report-export.dao.ts#L77)                           |

## Componentes involucrados

[`reports.controller.ts`](../../../app/src/modules/reports/reports.controller.ts), [`report-export-request.service.ts`](../../../app/src/modules/reports/services/report-export-request.service.ts), [`report-export-query.service.ts`](../../../app/src/modules/reports/services/report-export-query.service.ts), [`report-owner.ts`](../../../app/src/modules/reports/services/report-owner.ts), [`report-export.mapper.ts`](../../../app/src/modules/reports/mapper/report-export.mapper.ts), [`prisma-report-export.dao.ts`](../../../app/src/modules/reports/dao/prisma-report-export.dao.ts) y [`prisma-report-data.dao.ts`](../../../app/src/modules/reports/dao/prisma-report-data.dao.ts) (registradas en [`reports.module.ts:16`](../../../app/src/modules/reports/reports.module.ts#L16)).

## Seguridad

JWT, `export`, alcance forzado para operador y propiedad estricta (usuario, rol, IES). Una exportación activa por usuario limita el abuso. Los archivos contienen datos personales: se guardan 24 h en la base. Solo la generación se audita.

## Persistencia

`public.report_exports` (índice único parcial `report_exports_active`, FK a usuario con borrado en cascada). Lista y total en una transacción.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A0(["ADMIN"])
  A1(["SUPERVISOR"])
  A2(["IES_OPERATOR"])
  UC160["UC-160 Solicitar un informe"]
  A0 --> UC160
  A1 --> UC160
  A2 --> UC160
  UC161["UC-161 Consultar mis informes"]
  A0 --> UC161
  A1 --> UC161
  A2 --> UC161
  UC162["UC-162 Descargar un informe"]
  A0 --> UC162
  A1 --> UC162
  A2 --> UC162
```

### Secuencia de la ruta feliz

```mermaid
sequenceDiagram
  actor U as Usuario
  participant C as ReportsController
  participant S as RequestService
  participant DB as PostgreSQL
  U->>C: POST report-exports
  C->>S: create
  S->>DB: referencias
  S->>DB: INSERT PENDING
  S-->>U: 201
  U->>C: GET file
  C->>DB: fila propia y archivo vigente
  C-->>U: XLSX o 409
```

### Actividad

```mermaid
flowchart TD
  A["POST report-exports"] --> B{"Filtros válidos y en alcance?"}
  B -- "No" --> E["400, 403 o 404"]
  B --> C{"Ya hay activa?"}
  C -- "Si" --> F["409"]
  C -- "No" --> D["201 PENDING"]
```

### Estados

Ver [generación](report-generation.md).

## Pruebas

Existentes: [`report-export-request.service.spec.ts`](../../../app/src/modules/reports/services/report-export-request.service.spec.ts), [`report-export-query.service.spec.ts`](../../../app/src/modules/reports/services/report-export-query.service.spec.ts), [`report-export.mapper.spec.ts`](../../../app/src/modules/reports/mapper/report-export.mapper.spec.ts), [`reports.integration-spec.ts`](../../../app/test/reports.integration-spec.ts) (aislamiento por propietario).

No cubierto: ninguna prueba HTTP de estas rutas (permisos, CSRF, cabeceras de descarga), TTL de 24 h en la descarga, referencias cruzadas programa-IES.

## Trazabilidad

| Comportamiento       | Archivo                                                                                                                 | Clase o función | Evidencia   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------- | ----------- |
| Alcance al solicitar | [`report-export-request.service.ts:26`](../../../app/src/modules/reports/services/report-export-request.service.ts#L26) | `create`        | spec        |
| Propiedad            | [`prisma-report-export.dao.ts:33`](../../../app/src/modules/reports/dao/prisma-report-export.dao.ts#L33)                | `ownedBy`       | integración |
| Descarga             | [`report-export-query.service.ts:40`](../../../app/src/modules/reports/services/report-export-query.service.ts#L40)     | `download`      | spec        |
