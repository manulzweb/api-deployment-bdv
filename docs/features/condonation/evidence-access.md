# Consulta y descarga de evidencias

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Identificación

- Casos de uso: [UC-134](../../use-cases/condonation/UC-134-list-evidences.md), [UC-135](../../use-cases/condonation/UC-135-get-evidence.md), [UC-136](../../use-cases/condonation/UC-136-download-evidence-file.md)
- Nombre: Consulta y descarga de evidencias
- Dominio: condonation
- Estado: Implementado

## Objetivo

Listar, consultar y descargar evidencias sin exponer el almacenamiento.

## Actores

Todos los roles dentro de su alcance.

## Precondiciones

Beneficiario en alcance.

## Disparador

Consulta o descarga.

## Ruta feliz

1. JWT, permiso `evidence:upload` o `plan:approve`, throttle 60/min.
2. Zod valida ids y query.
3. Alcance del beneficiario.
4. Listado: `uploadedAt DESC, id`. Detalle: por id y mismo beneficiario.
5. Descarga: determina tipo por la extensión guardada, lee el archivo completo, verifica SHA-256, audita `EVIDENCE_DOWNLOAD` y responde como adjunto `evidence-<id>.<ext>` con `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff` y `Content-Security-Policy: default-src 'none'; sandbox`.

## Flujos alternativos

Rutas antiguas sin carpeta de estudiante (`carpeta/nombre`) siguen siendo legibles.

## Flujos de excepción

| Status | Mensaje                                             | Condición                                                    | Origen                                                                                                  |
| ------ | --------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| 400    | errores Zod                                         | `evidenceId` no UUID o query inválida                        | transversal                                                                                             |
| 404    | 404 del servicio de beneficiarios                   | Beneficiario inexistente o fuera de alcance                  | [`beneficiary-directory.ts:26`](../../../app/src/modules/evidences/beneficiary-directory.ts#L26)        |
| 404    | `Evidence "<id>" does not exist.`                   | Inexistente, de otro beneficiario o archivo ausente en disco | [`evidences.service.ts:316`](../../../app/src/modules/evidences/evidences.service.ts#L316)              |
| 500    | `The stored file failed its integrity check.`       | SHA-256 distinto                                             | [`evidences.service.ts:223`](../../../app/src/modules/evidences/evidences.service.ts#L223)              |
| 401    | (guard de autenticación; puede incluir `errorCode`) | Sin JWT válido o sin sesión/usuario vigente                  | transversal                                                                                             |
| 403    | (guard de autorización)                             | El rol no tiene ningún permiso exigido (deny-by-default)     | [`require-permission.decorator.ts`](../../../app/src/common/decorators/require-permission.decorator.ts) |
| 429    | ThrottlerException                                  | Límite global (100 peticiones/s) o el propio de la ruta      | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                                                 |
| 500    | Internal server error                               | IES sin esquema migrado o error no controlado                | [`tenant-prisma.service.ts`](../../../app/src/database/tenant-prisma.service.ts#L55)                    |

No hay filtro de excepciones propio: el cuerpo es el de NestJS, `{statusCode, message, error}`; en validación Zod `message` es una lista.

## Postcondiciones

Solo la descarga deja rastro de auditoría.

## Contrato de API

Prefijo `/api/v1`. Headers: `Authorization: Bearer <jwt>`. Las peticiones que no son GET exigen además `X-CSRF-Token` (obtenido en `GET /api/v1/csrf-token`) y las cookies `csrf_client` y `csrf_token` (con prefijo `__Host-` en producción).

### GET /api/v1/beneficiaries/{beneficiaryId}/evidences

- Permiso: `evidence:upload o plan:approve`. Roles: ADMIN, IES_OPERATOR, STUDENT, SUPERVISOR.
- Path params: `beneficiaryId`: string 1-64 sin espacios en los extremos.
- Query: `page` entero >= 1 (def. 1), `limit` 1-100 (def. 20); objeto estricto; `periodId` opcional 1-64.
- Body: no aplica
- Response: `{data:[evidencia], meta}`
- Códigos: 200, 400, 401, 403, 404, 429.

```http
GET /api/v1/beneficiaries/ben-ficticio-1/evidences?periodId=per-2026-2

200 {"data":[],"meta":{"page":1,"limit":20,"total":0,"totalPages":0}}
```

### GET /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}

- Permiso: `evidence:upload o plan:approve`. Roles: ADMIN, IES_OPERATOR, STUDENT, SUPERVISOR.
- Path params: `beneficiaryId`: string 1-64 sin espacios en los extremos; `evidenceId`: UUID.
- Query: no tiene (no aplica).
- Body: no aplica
- Response: evidencia: `id, beneficiaryId, planId, interviewId, trackingRecordId, previousEvidenceId, reviewComment, reviewedAt, reviewedById, periodId, evidenceType, description, fileFormat (PDF, WORD, JPG, PNG), sizeBytes, fileHash, version, status (PENDING, ACCEPTED, REJECTED), uploadedById, uploadedAt` (sin ruta).
- Códigos: 200, 400, 401, 403, 404, 429.

```http
GET /api/v1/beneficiaries/ben-ficticio-1/evidences/<uuid>

200 {"id":"<uuid>","status":"PENDING","version":1}  (abreviado)
```

### GET /api/v1/beneficiaries/{beneficiaryId}/evidences/{evidenceId}/file

- Permiso: `evidence:upload o plan:approve`. Roles: ADMIN, IES_OPERATOR, STUDENT, SUPERVISOR.
- Path params: `beneficiaryId`: string 1-64 sin espacios en los extremos; `evidenceId`: UUID.
- Query: no tiene (no aplica).
- Body: no aplica
- Response: binario (`application/pdf`, `application/msword`, DOCX, `image/png`, `image/jpeg`) con `Content-Disposition` y `Content-Length`
- Códigos: 200, 400, 401, 403, 404, 429, 500.

```http
GET /api/v1/beneficiaries/ben-ficticio-1/evidences/<uuid>/file

200 Content-Disposition: attachment; filename="evidence-<uuid>.pdf"
```

## Reglas de negocio

- **BR-CON-28** La ruta física nunca sale por la API; el nombre de descarga es evidence-<id>.<ext>. [`evidences.service.ts:206`](../../../app/src/modules/evidences/evidences.service.ts#L206)
- **BR-CON-29** Un archivo cuyo SHA-256 no coincide no se sirve (500). [`evidences.service.ts:216`](../../../app/src/modules/evidences/evidences.service.ts#L216)
- **BR-CON-30** Cada subida, revisión y descarga queda auditada en la tabla de auditoría. [`evidences.service.ts:264`](../../../app/src/modules/evidences/evidences.service.ts#L264)
- **BR-CON-32** Máximo 8 subidas simultáneas por instancia y 60 peticiones por minuto, cuenta y ruta de evidencias. [`file-storage.ts:18`](../../../app/src/config/file-storage.ts#L18)

## Componentes involucrados

`EvidencesController`, `EvidencesService`, `PrismaEvidenceDao`, `EvidenceMapper`, `LocalFileStorage`.

## Seguridad

Alcance + pertenencia de la evidencia al beneficiario (sin IDOR: ids ajenos dan 404). La ruta guardada no sale por la API. La descarga carga hasta 10 MiB en memoria sin límite de concurrencia (solo 60/min por cuenta).

Riesgos:

- **F-CON-14** (security, confirmado, baja): PNG/JPG se validan solo por firma (admite políglotas) y no hay análisis antimalware; se mitiga con descarga como adjunto, nosniff y CSP sandbox. Evidencia: [`evidence-file.ts:28`](../../../app/src/modules/evidences/rules/evidence-file.ts#L28). Recomendación: Recodificar imágenes y/o analizar antimalware.

## Persistencia

Lecturas de `evidences` (esquema IES) y del disco; escritura de auditoría en la descarga.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  R["Roles con acceso"] --> A(("UC-134 Listar"))
  R --> B(("UC-135 Consultar"))
  R --> C(("UC-136 Descargar"))
```

### Secuencia

```mermaid
sequenceDiagram
  participant C as Cliente
  participant S as EvidencesService
  participant D as PostgreSQL
  participant F as Almacenamiento
  C->>S: GET file
  S->>D: beneficiario y evidencia
  S->>F: open y leer
  S->>S: comparar SHA-256
  S->>D: auditoria EVIDENCE_DOWNLOAD
  S-->>C: 200 adjunto
```

### Actividad

```mermaid
flowchart TD
  A["Descarga"] --> B{"Evidencia del beneficiario en alcance"}
  B -- no --> X["404"]
  B -- sí --> C{"Archivo presente"}
  C -- no --> X
  C -- sí --> D{"Hash igual"}
  D -- no --> Y["500"]
  D -- sí --> E["Auditar y enviar"]
```

## Pruebas

Existentes: `evidences.service.spec.ts` (auditoría, integridad, archivo ausente, IDOR), `evidences.e2e-spec.ts` (cabeceras, alcance, id no UUID, sin listado de storage). No cubierto: rutas de tres segmentos inválidas, carga concurrente.

## Trazabilidad

| Comportamiento    | Archivo                                                                                          | Clase o función                | Evidencia |
| ----------------- | ------------------------------------------------------------------------------------------------ | ------------------------------ | --------- |
| Listado           | [`evidences.service.ts:112`](../../../app/src/modules/evidences/evidences.service.ts#L112)       | `findAll`                      | línea 112 |
| Pertenencia       | [`evidences.service.ts:132`](../../../app/src/modules/evidences/evidences.service.ts#L132)       | `findOne`                      | línea 132 |
| Descarga auditada | [`evidences.service.ts:176`](../../../app/src/modules/evidences/evidences.service.ts#L176)       | `download`                     | línea 176 |
| Integridad        | [`evidences.service.ts:216`](../../../app/src/modules/evidences/evidences.service.ts#L216)       | `readVerified`                 | línea 216 |
| Cabeceras         | [`evidences.controller.ts:290`](../../../app/src/modules/evidences/evidences.controller.ts#L290) | `EvidencesController.download` | línea 290 |
