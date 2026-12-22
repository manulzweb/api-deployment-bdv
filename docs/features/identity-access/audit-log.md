# Bitácora de auditoría

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

[UC-013](../../use-cases/identity-access/UC-013-query-audit-log.md), [UC-014](../../use-cases/identity-access/UC-014-record-audit-entry.md) · identity-access (transversal) · Estado: **Implementado**.

## Objetivo

Registrar quién hizo qué, sobre qué entidad y por qué, en una tabla de solo inserción, y permitir consultarla.

## Actores

`ADMIN` (consulta) · el sistema (escritura).

## Precondiciones

Consulta: `audit-log:view`.

## Disparador

`GET /api/v1/audit-entries`, o una operación auditable.

## Ruta feliz (consulta)

1. Autenticación y permiso `audit-log:view` ([controlador](../../../app/src/modules/audit/audit.controller.ts#L26)).
2. `auditLogQuerySchema` valida filtros.
3. `restrictToScope`: un alcance `IES` solo ve su IES ([servicio](../../../app/src/modules/audit/audit.service.ts#L68)). Con la matriz actual solo `ADMIN` tiene el permiso, así que esta rama no se alcanza.
4. Transacción con `findMany` (orden `createdAt` desc, `id` desc) y `count`.
5. `AuditLogMapper` devuelve la página.

## Ruta feliz (registro)

Hay tres vías de escritura:

1. **`@Auditable` + `AuditInterceptor`** (global, [`app.module.ts`](../../../app/src/app.module.ts#L69)); en este commit solo lo usan las tres escrituras de [usuarios](user-management.md). Exige usuario, lee `reason`, lee el valor anterior con Prisma, ejecuta el manejador y, si tiene éxito, inserta ([interceptor](../../../app/src/common/interceptors/audit.interceptor.ts#L50)).
2. **`AuditLogger`** (`PrismaAuditLogger`), dentro de la transacción del cambio; lo usan los demás dominios ([logger](../../../app/src/database/prisma-audit-logger.ts#L16)).
3. **`AuditService.record`** directo (restablecimiento de contraseña y programas).

Acciones: `CREATE`, `UPDATE`, `STATUS_CHANGE`, `PROMOTION`, `PERIOD_REOPEN`, `EVIDENCE_UPLOAD`, `EVIDENCE_DOWNLOAD`, `REPORT_EXPORT`, `REPORT_DOWNLOAD` ([puerto](../../../app/src/common/ports/audit-logger.ts#L4)).

## Flujos alternativos

- Sin id de entidad: se avisa en el log y no se audita.
- Valores sensibles (`password`, `secret`, `token`, `authorization`, `apikey`, `cookie`) → `[REDACTED]`; profundidad máxima 8, cadenas máx. 10 000 ([sanitizador](../../../app/src/common/utils/sanitize-audit-value.ts#L5)).
- En `PrismaAuditLogger`, sin usuario se guarda `system` / `SYSTEM`.

## Flujos de excepción

| Status    | Mensaje                                                      | Condición                                   | Origen                                                                         |
| --------- | ------------------------------------------------------------ | ------------------------------------------- | ------------------------------------------------------------------------------ |
| 400       | `dateFrom cannot be after dateTo.` y errores Zod             | filtros inválidos o parámetros desconocidos | [schema](../../../app/src/modules/audit/schemas/audit-log-query.schema.ts#L16) |
| 401 / 403 |                                                              | sin identidad o sin permiso                 | [control de acceso](access-control.md)                                         |
| 403       | `You may not read the audit log of another IES.`             | alcance IES pidiendo otra IES               | [servicio](../../../app/src/modules/audit/audit.service.ts#L73)                |
| 401       | `An authenticated user is required for this audited action.` | manejador auditable sin usuario             | [interceptor](../../../app/src/common/interceptors/audit.interceptor.ts#L60)   |

Si la inserción del interceptor falla, la respuesta se entrega igual y solo queda un log.

## Postcondiciones

La consulta no modifica datos.

## Contrato de API

### GET /api/v1/audit-entries

`Authorization: Bearer <jwt>`. Query estricta: `page` (≥1, 1) · `limit` (1 a 100, 20) · `userId`, `iesId`, `studentId` (1 a 100) · `action` (enum) · `entity` (1 a 80) · `entityId` (1 a 120) · `dateFrom`, `dateTo` (ISO 8601 con zona). Respuestas 200, 400, 401, 403.

Cada elemento: `id`, `userId`, `userRole`, `iesId?`, `action`, `entity`, `entityId`, `studentId?`, `oldValue?`, `newValue?`, `reason?`, `sourceIp?`, `createdAt`.

```http
GET /api/v1/audit-entries?entity=User&limit=1
Authorization: Bearer <jwt>
```

```json
{
  "data": [
    {
      "id": "aud_demo",
      "userId": "usr_admin",
      "userRole": "ADMIN",
      "iesId": null,
      "action": "UPDATE",
      "entity": "User",
      "entityId": "usr_demo",
      "studentId": null,
      "oldValue": { "role": "SUPERVISOR" },
      "newValue": { "body": { "role": "ADMIN" } },
      "reason": "Cambio de funciones",
      "sourceIp": "192.0.2.10",
      "createdAt": "2026-12-21T10:00:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 1,
    "total": 1,
    "totalPages": 1,
    "hasNext": false,
    "hasPrev": false
  }
}
```

## Reglas de negocio

- BR-IAM-032: la tabla rechaza `UPDATE`, `DELETE` y `TRUNCATE` mediante disparadores ([migración](../../../app/prisma/migrations/20261210162233_audit_logs/migration.sql#L38)).
- BR-IAM-033: credenciales redactadas antes de guardar ([sanitizador](../../../app/src/common/utils/sanitize-audit-value.ts#L32)).
- BR-IAM-034: un alcance IES solo consulta su IES ([servicio](../../../app/src/modules/audit/audit.service.ts#L68)).
- BR-IAM-035: el interceptor registra solo tras el éxito y un fallo no revierte la operación ([interceptor](../../../app/src/common/interceptors/audit.interceptor.ts#L85)).

## Componentes involucrados

`AuditModule` (global, liga `AuditLogWriter` a `AuditService`), `AuditController`, `AuditService`, `AuditLogMapper`, `AuditInterceptor`, `Auditable`, [`audited-request.ts`](../../../app/src/common/utils/audited-request.ts).

## Seguridad

Solo lectura por API. La bitácora contiene datos personales que no pueden borrarse. `sourceIp` depende de `TRUST_PROXY_HOPS`; las escrituras por `PrismaAuditLogger` no guardan IP. Consultar la bitácora no se audita.

## Persistencia

`public.audit_logs` con índices por `(student_id, created_at)`, `user_id`, `ies_id`, `(entity, entity_id)`, `created_at`. El `iesId` del interceptor es el del **actor**, no el de la entidad (F-IAM-010).

## Diagramas

```mermaid
flowchart LR
  A(["Administrador"]) --> Q["UC-013 Consultar bitacora"]
  S(["Sistema"]) --> R["UC-014 Registrar operacion"]
```

```mermaid
sequenceDiagram
  participant A as Admin
  participant C as AuditController
  participant S as AuditService
  participant D as PostgreSQL
  A->>C: GET /api/v1/audit-entries
  C->>S: findAuditLogs
  S->>D: findMany y count
  S-->>A: 200 pagina
```

```mermaid
flowchart TD
  A["Peticion auditable"] --> B{"Hay usuario"}
  B -- no --> X["401"]
  B -- si --> C{"Motivo valido"}
  C -- no --> Y["400"]
  C -- si --> D["Lee valor anterior"] --> E["Ejecuta manejador"] --> F{"Exito"}
  F -- si --> G["Inserta en audit_logs"]
  F -- no --> H["Sin registro"]
```

## Pruebas

- [`audit-log.mapper.spec.ts`](../../../app/src/modules/audit/mapper/audit-log.mapper.spec.ts), [`audited-request.spec.ts`](../../../app/src/common/utils/audited-request.spec.ts), [`sanitize-audit-value.spec.ts`](../../../app/src/common/utils/sanitize-audit-value.spec.ts).
- No cubierto en el manifiesto de este dominio: `AuditService`, controlador, `AuditInterceptor`, disparadores de solo inserción.

## Trazabilidad

| Comportamiento | Archivo                                                                               | Clase o función    | Evidencia                |
| -------------- | ------------------------------------------------------------------------------------- | ------------------ | ------------------------ |
| Consulta       | [audit.service.ts](../../../app/src/modules/audit/audit.service.ts#L34)               | `findAuditLogs`    | sin prueba               |
| Interceptor    | [audit.interceptor.ts](../../../app/src/common/interceptors/audit.interceptor.ts#L40) | `AuditInterceptor` | sin prueba               |
| Mapeo          | [audit-log.mapper.ts](../../../app/src/modules/audit/mapper/audit-log.mapper.ts#L28)  | `toPageResponse`   | audit-log.mapper.spec.ts |
