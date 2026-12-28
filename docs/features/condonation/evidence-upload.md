# Subida de evidencias

> Rama documentada `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Identificación

- Casos de uso: [UC-133](../../use-cases/condonation/UC-133-upload-evidence.md)
- Nombre: Subida de evidencias
- Dominio: condonation
- Estado: Implementado (con filtros de contenido eludibles, F-CON-01 y F-CON-02)

## Objetivo

Adjuntar un archivo a un beneficiario y periodo, opcionalmente ligado a un plan, entrevista o registro de seguimiento, con versionado.

## Actores

ADMIN, IES_OPERATOR, STUDENT (SUPERVISOR no sube).

## Precondiciones

Beneficiario en alcance; periodo existente; NIT de la IES válido como carpeta.

## Disparador

Envío `multipart/form-data`.

## Ruta feliz

1. CSRF, JWT, permiso `evidence:upload`, throttle 60/min.
2. `ConcurrencyLimitInterceptor` (8 por instancia) antes de leer el cuerpo.
3. Multer en memoria: 1 archivo en `file`, máximo 10 MiB, 7 campos.
4. Zod valida parámetros y campos.
5. Alcance del beneficiario (404).
6. `checkEvidenceFile`: extensión, MIME declarado y contenido.
7. Periodo existente.
8. Nombre `<uuid>.<ext>`, carpeta NIT/documento saneado; escritura con `wx`, 0600.
9. Transacción IES: lock si hay plan o versión previa; beneficiario no condonado (causa distinta de `CONDONATION`) y plan `FOR SHARE` del mismo beneficiario y periodo en estado admitido; entrevista/registro; versión; insert; auditoría `EVIDENCE_UPLOAD`.
10. Si la transacción falla se borra el archivo. 201 con `Location`.

## Flujos alternativos

- Sin `planId`: no se consulta plan ni estado del beneficiario.
- Nueva versión: `previousEvidenceId` debe ser la última; `version = anterior + 1`; las anteriores se conservan.
- `.jpeg` se guarda como `.jpg`. Excel no se admite.

## Flujos de excepción

| Status | Mensaje                                                                                                     | Condición                                                | Origen                                                                                                             |
| ------ | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 400    | `A file is required in the "file" field.`                                                                   | Sin archivo                                              | [`evidences.controller.ts:213`](../../../app/src/modules/evidences/evidences.controller.ts#L213)                   |
| 400    | `The file is empty.`                                                                                        | Vacío                                                    | [`evidence-file.ts:135`](../../../app/src/modules/evidences/rules/evidence-file.ts#L135)                           |
| 400    | `Only these file extensions are allowed: pdf, doc, docx, png, jpg, jpeg.`                                   | Extensión                                                | [`evidence-file.ts:142`](../../../app/src/modules/evidences/rules/evidence-file.ts#L142)                           |
| 400    | `A .<ext> file must be sent as <mime>.`                                                                     | MIME declarado distinto                                  | [`evidence-file.ts:148`](../../../app/src/modules/evidences/rules/evidence-file.ts#L148)                           |
| 400    | `The content of the file does not match its extension.` u otro motivo de contenido activo/no inspeccionable | Contenido                                                | [`evidence-file.ts:152`](../../../app/src/modules/evidences/rules/evidence-file.ts#L152)                           |
| 400    | errores Zod o de multer (campos o archivos de más)                                                          | Formulario inválido                                      | [`evidences.controller.ts:152`](../../../app/src/modules/evidences/evidences.controller.ts#L152)                   |
| 404    | 404 del servicio de beneficiarios                                                                           | Beneficiario inexistente o fuera de alcance              | [`beneficiary-directory.ts:26`](../../../app/src/modules/evidences/beneficiary-directory.ts#L26)                   |
| 404    | periodo inexistente                                                                                         | `periodId` desconocido                                   | [`evidences.service.ts:79`](../../../app/src/modules/evidences/evidences.service.ts#L79)                           |
| 404    | `Plan not found for this beneficiary and period.`                                                           | Plan ajeno                                               | [`prisma-evidence.dao.ts:94`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L94)                   |
| 404    | `Interview not found...` / `Tracking record not found...` / `Previous evidence not found.`                  | Adjunto o versión ajena                                  | [`prisma-evidence.dao.ts:110`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L110)                 |
| 409    | `The beneficiary has completed condonation.`                                                                | condonado, causa `CONDONATION` (solo con `planId`)       | [`prisma-evidence.dao.ts:76`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L76)                   |
| 409    | `A condonation plan in <status> does not accept evidences; ...`                                             | Plan bloqueado                                           | [`plan-evidence.ts:23`](../../../app/src/modules/evidences/rules/plan-evidence.ts#L23)                             |
| 409    | `The previous evidence already has a newer version; replace the latest one.`                                | Versión no última                                        | [`prisma-evidence.dao.ts:144`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L144)                 |
| 409    | `The tax id of the IES must be corrected before it can store files.`                                        | NIT no apto                                              | [`ies-folder-directory.ts:29`](../../../app/src/modules/evidences/ies-folder-directory.ts#L29)                     |
| 413    | File too large                                                                                              | Más de 10 MiB                                            | [`evidences.controller.ts:154`](../../../app/src/modules/evidences/evidences.controller.ts#L154)                   |
| 429    | `Too many uploads are being processed. Try again later.` + `Retry-After: 10`                                | Concurrencia                                             | [`concurrency-limit.interceptor.ts:38`](../../../app/src/common/interceptors/concurrency-limit.interceptor.ts#L38) |
| 401    | (guard de autenticación; puede incluir `errorCode`)                                                         | Sin JWT válido o sin sesión/usuario vigente              | transversal                                                                                                        |
| 403    | (guard de autorización)                                                                                     | El rol no tiene ningún permiso exigido (deny-by-default) | [`require-permission.decorator.ts`](../../../app/src/common/decorators/require-permission.decorator.ts)            |
| 403    | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`)                                                | POST/PATCH sin token CSRF válido, también con Bearer     | [`csrf.ts`](../../../app/src/config/csrf.ts#L93)                                                                   |
| 429    | ThrottlerException                                                                                          | Límite global (100 peticiones/s) o el propio de la ruta  | [`throttle.ts`](../../../app/src/config/throttle.ts#L8)                                                            |
| 500    | Internal server error                                                                                       | IES sin esquema migrado o error no controlado            | [`tenant-prisma.service.ts`](../../../app/src/database/tenant-prisma.service.ts#L55)                               |

No hay filtro de excepciones propio: el cuerpo es el de NestJS, `{statusCode, message, error}`; en validación Zod `message` es una lista.

## Postcondiciones

Archivo en disco, fila en `evidences` en PENDING y auditoría.

## Contrato de API

Prefijo `/api/v1`. Headers: `Authorization: Bearer <jwt>`. Las peticiones que no son GET exigen además `X-CSRF-Token` (obtenido en `GET /api/v1/csrf-token`) y las cookies `csrf_client` y `csrf_token` (con prefijo `__Host-` en producción).

### POST /api/v1/beneficiaries/{beneficiaryId}/evidences

- Permiso: `evidence:upload`. Roles: ADMIN, IES_OPERATOR, STUDENT.
- Path params: `beneficiaryId`: string 1-64 sin espacios en los extremos.
- Query: no tiene (no aplica).
- Body: multipart estricto: `file` (obligatorio); `periodId` 1-64 y `evidenceType` 1-100 obligatorios; `planId`, `interviewId`, `trackingRecordId` 1-64, `previousEvidenceId` UUID, `description` 1-1000 opcionales.
- Response: evidencia: `id, beneficiaryId, planId, interviewId, trackingRecordId, previousEvidenceId, reviewComment, reviewedAt, reviewedById, periodId, evidenceType, description, fileFormat (PDF, WORD, JPG, PNG), sizeBytes, fileHash, version, status (PENDING, ACCEPTED, REJECTED), uploadedById, uploadedAt` (sin ruta).
- Códigos: 201, 400, 401, 403, 404, 409, 413, 429.

```http
POST /api/v1/beneficiaries/ben-ficticio-1/evidences
Content-Type: multipart/form-data
  file=@certificado.pdf;type=application/pdf
  periodId=per-2026-2
  evidenceType=Certificado

201 {"id":"<uuid>","status":"PENDING","version":1,"fileFormat":"PDF","sizeBytes":1024}  (abreviado)
```

## Reglas de negocio

- **BR-CON-22** Archivo de evidencia: extensión permitida, MIME declarado y contenido deben coincidir; no vacío; máximo 10 MiB. [`evidence-file.ts:131`](../../../app/src/modules/evidences/rules/evidence-file.ts#L131)
- **BR-CON-23** Se intenta rechazar PDF con contenido activo u object streams no inspeccionables, pero el filtro se elude en variantes reproducidas (F-CON-01, F-SEC-01). [`pdf-content.ts:60`](../../../app/src/modules/evidences/rules/pdf-content.ts#L60)
- **BR-CON-24** Se intenta rechazar DOC/DOCX con macros, objetos embebidos, referencias externas, cifrado o DDE, pero hay variantes de referencias externas y DDE en DOCX que se aceptan (F-CON-02). [`office-content.ts:48`](../../../app/src/modules/evidences/rules/office-content.ts#L48)
- **BR-CON-25** Un plan solo acepta evidencias en DRAFT, REJECTED, RETURNED, CORRECTED, APPROVED o IN_PROGRESS (un STUDENT, no en REJECTED ni CORRECTED) y debe ser del mismo beneficiario y periodo. [`plan-evidence.ts:8`](../../../app/src/modules/evidences/rules/plan-evidence.ts#L8)
- **BR-CON-26** Entrevista y registro de seguimiento adjuntos deben ser del mismo beneficiario y periodo. [`prisma-evidence.dao.ts:102`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L102)
- **BR-CON-27** Una nueva versión reemplaza solo a la última, con mismo dueño, periodo, adjuntos y tipo. [`prisma-evidence.dao.ts:122`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L122)
- **BR-CON-30** Cada subida, revisión y descarga queda auditada en la tabla de auditoría. [`evidences.service.ts:264`](../../../app/src/modules/evidences/evidences.service.ts#L264)
- **BR-CON-32** Máximo 8 subidas simultáneas por instancia y 60 peticiones por minuto, cuenta y ruta de evidencias. [`file-storage.ts:18`](../../../app/src/config/file-storage.ts#L18)

## Componentes involucrados

`EvidencesController`, `EvidencesService`, `PrismaEvidenceDao`, `BeneficiariesServiceDirectory`, `IesServiceFolderDirectory`, `AcademicPeriodsDirectory`, `LocalFileStorage`, reglas `evidence-file`, `pdf-content`, `office-content`, `compound-file`, `plan-evidence`.

## Seguridad

JWT + sesión, CSRF, `evidence:upload`, alcance antes de analizar el contenido (el cuerpo ya está en memoria). Controles de abuso: 10 MiB, 1 archivo, 8 concurrentes, 60/min. Límites de inflado: PDF 32 MiB; DOCX 1000 entradas, 16 MiB por parte y 32 MiB total; lector OLE2 sin bucles ni sectores repetidos. El nombre original solo aporta la extensión. `activity_execution_id` existe en la tabla pero la API no lo acepta.

Riesgos:

- **F-CON-01** (security, confirmado, alta): El filtro de PDF se elude: un object stream comprimido con /JavaScript se acepta si su diccionario supera la ventana de 2048 caracteres o si antes aparece un "stream" falso en un comentario (reproducido con checkPdf en una copia del código). Evidencia: [`pdf-content.ts:103`](../../../app/src/modules/evidences/rules/pdf-content.ts#L103), [`pdf-content.ts:115`](../../../app/src/modules/evidences/rules/pdf-content.ts#L115). Recomendación: Parsear la estructura real del PDF (xref/objetos) con una librería mantenida o rechazar todo ObjStm no atribuible; añadir pruebas de ambos casos.
- **F-CON-02** (security, confirmado, alta): El filtro de DOCX se elude y acepta plantillas remotas y DDE usando comillas simples en atributos XML, ">" dentro de un valor, elemento Relationship con prefijo de espacio de nombres o partes XML en UTF-16 (reproducido con checkOpenXml). Evidencia: [`office-content.ts:37`](../../../app/src/modules/evidences/rules/office-content.ts#L37), [`office-content.ts:102`](../../../app/src/modules/evidences/rules/office-content.ts#L102), [`office-content.ts:144`](../../../app/src/modules/evidences/rules/office-content.ts#L144). Recomendación: Usar un parser XML real con namespaces y detección de codificación; rechazar partes no UTF-8.
- **F-CON-08** (security, confirmado, media): Sin cuota de almacenamiento por beneficiario o IES, ni borrado o retención: una cuenta puede subir hasta 60 archivos de 10 MiB por minuto. Evidencia: [`file-storage.ts:15`](../../../app/src/config/file-storage.ts#L15), [`evidences.service.ts:87`](../../../app/src/modules/evidences/evidences.service.ts#L87). Recomendación: Cuota por beneficiario/IES, alerta de disco y política de retención.
- **F-CON-09** (security, potencial, media): Los 8 permisos de subida son globales por instancia y sin límite por cuenta; subidas lentas de una sola cuenta pueden dejar a las demás con 429. Evidencia: [`evidences.controller.ts:94`](../../../app/src/modules/evidences/evidences.controller.ts#L94), [`concurrency-limit.interceptor.ts:38`](../../../app/src/common/interceptors/concurrency-limit.interceptor.ts#L38). Recomendación: Límite de concurrencia por usuario y timeout de cuerpo en proxy.
- **F-CON-10** (technical, confirmado, media): Un número de documento que empiece por un carácter no alfanumérico (el esquema admite cualquier texto de 1 a 30) produce un segmento de carpeta inválido y la subida responde 500. Evidencia: [`evidences.service.ts:321`](../../../app/src/modules/evidences/evidences.service.ts#L321), [`local-file-storage.ts:23`](../../../app/src/modules/storage/local-file-storage.ts#L23). Recomendación: Derivar la carpeta del id del beneficiario o validar el documento en el alta.
- **F-CON-11** (technical, confirmado, baja): La subida sin planId se acepta para beneficiarios condonados (el OpenAPI declara 409) y ni planes ni evidencias miran otros estados del beneficiario (retirado, pérdida del beneficio). Evidencia: [`prisma-evidence.dao.ts:69`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L69), [`condonation-plans.service.ts:90`](../../../app/src/modules/condonation-plans/services/condonation-plans.service.ts#L90). Recomendación: Comprobar el estado del beneficiario en todas las rutas de escritura.
- **F-CON-14** (security, confirmado, baja): PNG/JPG se validan solo por firma (admite políglotas) y no hay análisis antimalware; se mitiga con descarga como adjunto, nosniff y CSP sandbox. Evidencia: [`evidence-file.ts:28`](../../../app/src/modules/evidences/rules/evidence-file.ts#L28). Recomendación: Recodificar imágenes y/o analizar antimalware.
- **F-CON-15** (technical, potencial, baja): Fallo de escritura o caída entre escribir el archivo y confirmar la fila deja archivos huérfanos (write está fuera del try); O_NOFOLLOW no cubre enlaces en carpetas intermedias. Evidencia: [`evidences.service.ts:87`](../../../app/src/modules/evidences/evidences.service.ts#L87), [`local-file-storage.ts:83`](../../../app/src/modules/storage/local-file-storage.ts#L83). Recomendación: Limpiar en error de escritura y barrido de huérfanos.
- **F-CON-17** (doc, confirmado, baja): El comentario de EVIDENCE_UPLOADS dice que el archivo se "scanned" (no existe análisis antimalware). Evidencia: [`file-storage.ts:19`](../../../app/src/config/file-storage.ts#L19). Recomendación: Corregir el comentario.

## Persistencia

Disco (`FILE_STORAGE_DIR`, por defecto `storage`) y `evidences` del esquema IES (CHECK `size_bytes > 0`, `version >= 1`), más `audit_logs`. El archivo se escribe antes de la transacción (no atómico). Lock asesor por beneficiario y `FOR SHARE` del plan frente a cambios de estado.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["ADMIN, IES_OPERATOR, STUDENT"] --> U(("UC-133 Subir evidencia"))
  U -.-> S(("UC-138 Custodiar archivo"))
```

### Secuencia

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant S as EvidencesService
  participant F as Almacenamiento
  participant D as PostgreSQL
  C->>A: POST multipart
  A->>A: seguridad, concurrencia, multer, Zod
  A->>S: upload
  S->>D: beneficiario en alcance
  S->>S: revisar archivo
  S->>F: write
  S->>D: transaccion insert y auditoria
  alt falla
    S->>F: remove
  end
  A-->>C: 201
```

### Actividad

```mermaid
flowchart TD
  A["Subida"] --> B{"Cupo libre"}
  B -- no --> X["429"]
  B -- sí --> C{"Hasta 10 MiB"}
  C -- no --> Y["413"]
  C -- sí --> D{"Alcance, archivo y periodo válidos"}
  D -- no --> Z["404 o 400"]
  D -- sí --> E["Escribir archivo"] --> F{"Transacción correcta"}
  F -- no --> G["Borrar archivo y error"]
  F -- sí --> H["201"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> ACCEPTED
  PENDING --> REJECTED
```

## Pruebas

Existentes: `evidences.service.spec.ts`, `evidence-file.spec.ts`, `pdf-content.spec.ts`, `office-content.spec.ts`, `compound-file.spec.ts`, `plan-evidence.spec.ts`, `prisma-evidence.dao.spec.ts`, `evidences.e2e-spec.ts` (DAO en memoria), integración de planes (estados y versiones contra Postgres). No cubierto: los bypass de F-CON-01/02, 429 de extremo a extremo.

## Trazabilidad

| Comportamiento         | Archivo                                                                                          | Clase o función            | Evidencia |
| ---------------------- | ------------------------------------------------------------------------------------------------ | -------------------------- | --------- |
| Flujo de subida        | [`evidences.service.ts:71`](../../../app/src/modules/evidences/evidences.service.ts#L71)         | `EvidencesService.upload`  | línea 71  |
| Tipos admitidos        | [`evidence-file.ts:70`](../../../app/src/modules/evidences/rules/evidence-file.ts#L70)           | `ALLOWED_TYPES`            | línea 70  |
| PDF                    | [`pdf-content.ts:60`](../../../app/src/modules/evidences/rules/pdf-content.ts#L60)               | `checkPdf`                 | línea 60  |
| DOCX                   | [`office-content.ts:48`](../../../app/src/modules/evidences/rules/office-content.ts#L48)         | `checkOpenXml`             | línea 48  |
| DOC                    | [`office-content.ts:180`](../../../app/src/modules/evidences/rules/office-content.ts#L180)       | `checkLegacyOffice`        | línea 180 |
| Inserción y versión    | [`prisma-evidence.dao.ts:61`](../../../app/src/modules/evidences/dao/prisma-evidence.dao.ts#L61) | `PrismaEvidenceDao.create` | línea 61  |
| Límite de concurrencia | [`evidences.controller.ts:94`](../../../app/src/modules/evidences/evidences.controller.ts#L94)   | `evidenceUploads`          | línea 94  |
