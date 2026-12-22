# Revisión de evidencias

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Identificación

- Casos de uso: [UC-137](../../use-cases/condonation/UC-137-review-evidence.md)
- Nombre: Revisión de evidencias
- Dominio: condonation
- Estado: Implementado

## Objetivo

Aceptar o rechazar una evidencia PENDING.

## Actores

ADMIN y SUPERVISOR.

## Precondiciones

Evidencia PENDING del beneficiario.

## Disparador

Decisión de la Secretaría.

## Ruta feliz

1. CSRF, JWT, `plan:approve`, throttle.
2. Zod valida ids y body.
3. Alcance del beneficiario.
4. En transacción IES: `updateMany` donde `id`, `beneficiaryId` y `status=PENDING`.
5. Auditoría `UPDATE` (PENDING -> nuevo estado, comentario como motivo).
6. 200 con la evidencia.

## Flujos alternativos

Aceptar puede llevar comentario o no.

## Flujos de excepción

| Status | Mensaje                                                      | Condición                                                | Origen                                                                                                   |
| ------ | ------------------------------------------------------------ | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 400    | `A rejection requires a comment.`                            | REJECTED sin comentario                                  | [`review-evidence.schema.ts:9`](../../../app/src/modules/evidences/schemas/review-evidence.schema.ts#L9) |
| 404    | 404 del servicio de beneficiarios                            | Beneficiario inexistente o fuera de alcance              | [`beneficiary-directory.ts:26`](../../../app/src/modules/evidences/beneficiary-directory.ts#L26)         |
| 404    | `Evidence "<id>" does not exist.`                            | Inexistente, de otro beneficiario o ya revisada          | [`evidences.service.ts:156`](../../../app/src/modules/evidences/evidences.service.ts#L156)               |
| 401    | (guard de autenticación; puede incluir `errorCode`)          | Sin JWT válido o sin sesión/usuario vigente              | transversal                                                                                              |
| 403    | (guard de autorización)                                      | El rol no tiene ningún permiso exigido (deny-by-default) | [`require-permission.decorator.ts`](../../../app/src/common/decorators/require-permission.decorator.ts)  |
| 403    | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`) | POST/PATCH sin token CSRF válido, también con Bearer     | [`csrf.ts`](../../../app/src/config/csrf.ts#L93)                                                         |
| 429    | ThrottlerException                                           | Límite global (100 peticiones/s) o el propio de la ruta  | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                                                  |
| 500    | Internal server error                                        | IES sin esquema migrado o error no controlado            | [`tenant-prisma.service.ts`](../../../app/src/database/tenant-prisma.service.ts#L55)                     |

No hay filtro de excepciones propio: el cuerpo es el de NestJS, `{statusCode, message, error}`; en validación Zod `message` es una lista.

## Postcondiciones

Evidencia ACCEPTED o REJECTED con revisor y fecha; decisión irreversible por API (se corrige subiendo una versión).

## Contrato de API

Prefijo `/api/v1`. Headers: `Authorization: Bearer <jwt>`. Las peticiones que no son GET exigen además `X-CSRF-Token` (obtenido en `GET /api/v1/csrf-token`) y las cookies `csrf_client` y `csrf_token` (con prefijo `__Host-` en producción).

### PATCH /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/review

- Permiso: `plan:approve`. Roles: ADMIN, SUPERVISOR.
- Path params: `beneficiaryId`: string 1-64 sin espacios en los extremos; `evidenceId`: UUID.
- Query: no tiene (no aplica).
- Body: estricto: `status` ACCEPTED o REJECTED; `comment` 1-1000 (obligatorio al rechazar).
- Response: evidencia: `id, beneficiaryId, planId, interviewId, trackingRecordId, previousEvidenceId, reviewComment, reviewedAt, reviewedById, periodId, evidenceType, description, fileFormat (PDF, WORD, JPG, PNG), sizeBytes, fileHash, version, status (PENDING, ACCEPTED, REJECTED), uploadedById, uploadedAt` (sin ruta).
- Códigos: 200, 400, 401, 403, 404, 429.

```http
PATCH /api/v1/beneficiaries/ben-ficticio-1/evidences/<uuid>/review
{"status":"REJECTED","comment":"Escaneo ilegible"}

200 {"status":"REJECTED","reviewComment":"Escaneo ilegible"}  (abreviado)
```

## Reglas de negocio

- **BR-CON-30** Cada subida, revisión y descarga queda auditada en la tabla de auditoría. [`evidences.service.ts:264`](../../../app/src/modules/evidences/evidences.service.ts#L264)
- **BR-CON-31** Solo se revisan evidencias PENDING; rechazar exige comentario. [`prisma-evidence.dao.ts:47`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L47)

## Componentes involucrados

`EvidencesController.review`, `EvidencesService.review`, `PrismaEvidenceDao.review`, `AuditLogger`.

## Seguridad

Permiso `plan:approve`; CSRF; auditoría en la misma transacción. Sin separación entre quien sube y quien revisa.

Riesgos:

- **F-CON-12** (security, confirmado, baja): No hay separación de funciones: un ADMIN puede subir una evidencia, aceptarla él mismo y emitir el cierre. Evidencia: [`evidences.controller.ts:121`](../../../app/src/modules/evidences/evidences.controller.ts#L121), [`index.ts:62`](../../../app/src/common/enums/index.ts#L62). Recomendación: Impedir revisar lo subido por el propio usuario.
- **F-CON-13** (technical, confirmado, baja): Revisar una evidencia inexistente o ya revisada responde 404 (no 409); se puede revisar una versión ya reemplazada y no se comprueba el estado del plan ni del beneficiario. Evidencia: [`evidences.service.ts:156`](../../../app/src/modules/evidences/evidences.service.ts#L156), [`prisma-evidence.dao.ts:47`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L47). Recomendación: Distinguir 409 y limitar la revisión a la última versión.
- **F-CON-05** (technical, confirmado, media): Las versiones reemplazadas siguen contando: una v1 ACCEPTED con v2 REJECTED permite el cierre, y una v1 PENDING reemplazada lo bloquea. Evidencia: [`prisma-condonation-plan.dao.ts:230`](../../../app/src/modules/condonation-plans/dao/prisma-condonation-plan.dao.ts#L230), [`closure.service.ts:26`](../../../app/src/modules/condonation-plans/services/closure.service.ts#L26). Recomendación: Contar solo la última versión de cada cadena.

## Persistencia

`evidences` (CHECK: REJECTED exige `review_comment`) y `audit_logs`. El filtro por `status=PENDING` evita dos decisiones concurrentes.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  R["ADMIN o SUPERVISOR"] --> U(("UC-137 Revisar evidencia"))
```

### Secuencia

```mermaid
sequenceDiagram
  participant R as Revisor
  participant S as EvidencesService
  participant D as PostgreSQL
  R->>S: PATCH review
  S->>D: beneficiario
  S->>D: update si PENDING y auditoria
  S-->>R: 200
```

### Actividad

```mermaid
flowchart TD
  A["Revisar"] --> B{"Body válido"}
  B -- no --> X["400"]
  B -- sí --> C{"PENDING del beneficiario"}
  C -- no --> Y["404"]
  C -- sí --> D["Actualizar y auditar"] --> E["200"]
```

### Estados

```mermaid
stateDiagram-v2
  PENDING --> ACCEPTED
  PENDING --> REJECTED
```

## Pruebas

Existentes: `review-evidence.schema.spec.ts`, `evidences.service.spec.ts`, `evidences.e2e-spec.ts` (roles). No cubierto: `PrismaEvidenceDao.review` contra Postgres, segunda revisión.

## Trazabilidad

| Comportamiento         | Archivo                                                                                                  | Clase o función              | Evidencia |
| ---------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------- | --------- |
| Ruta                   | [`evidences.controller.ts:119`](../../../app/src/modules/evidences/evidences.controller.ts#L119)         | `EvidencesController.review` | línea 119 |
| Servicio y auditoría   | [`evidences.service.ts:138`](../../../app/src/modules/evidences/evidences.service.ts#L138)               | `EvidencesService.review`    | línea 138 |
| Guarda PENDING         | [`prisma-evidence.dao.ts:47`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L47)         | `PrismaEvidenceDao.review`   | línea 47  |
| Comentario obligatorio | [`review-evidence.schema.ts:4`](../../../app/src/modules/evidences/schemas/review-evidence.schema.ts#L4) | `reviewEvidenceSchema`       | línea 4   |
