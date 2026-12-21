# Consulta de fichas y consolidado

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Fuente: código. [Índice de API](../../api/academic-tracking.md).

## Identificación

- **Casos de uso:** [UC-063](../../use-cases/academic-tracking/UC-063-list-consolidated-tracking.md), [UC-064](../../use-cases/academic-tracking/UC-064-view-tracking-record.md)
- **Dominio:** academic-tracking · **Estado:** Implementado

## Objetivo

Listar el consolidado multi-IES y consultar una ficha con estructura del modelo, notas e inglés.

## Actores

Administrador, Supervisor, Operador IES, Estudiante.

## Precondiciones

Sesión válida; vistas `public.v_tracking_records`, `v_beneficiaries`, `v_cutoff_grades`, `v_english_records` construidas.

## Disparador

`GET` del listado, por id o por beneficiario y periodo.

## Ruta feliz (listado)

1. Petición con filtros opcionales.
2. Pipeline común: middleware CSRF en escrituras ([`csrf.ts`](../../../app/src/config/csrf.ts)), JWT EdDSA + sesión y usuario `ACTIVE` leídos de BD ([`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)), límite de 100 peticiones/s por cuenta o IP ([`throttle.ts`](../../../app/src/config/throttle.ts)), `@RequirePermission` (deny-by-default) y validación Zod ([`app.setup.ts`](../../../app/src/app.setup.ts)). Basta uno de `tracking-record:create`, `tracking-record:review`, `reports:view`.
3. Zod de query.
4. Restringe filtros al alcance ([`restrictToScope`](../../../app/src/modules/academic-tracking/services/tracking-consolidated.service.ts#L37)); si piden otra IES u otro estudiante, devuelve página vacía.
5. SQL parametrizado sobre las vistas, orden `periodo desc, nombre, id`, más `COUNT` ([`findConsolidated`](../../../app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts#L460)).
6. Añade notas, inglés y componentes; responde `{ data, meta }`.

Ficha individual: se busca la IES en la vista, se lee en su esquema, se aplica el alcance, se carga la versión y se ordenan las notas por posición. La consulta por periodo parte del beneficiario y **nunca crea** la ficha.

## Flujos alternativos

Filtro `academicStatus=IN_PROGRESS` equivale a `academic_status IS NULL`. `search` busca por nombre o documento (`ILIKE`, con `%`, `_` y `\` escapados).

## Flujos de excepción

| HTTP | Mensaje                                                                 | Condición                                                         | Origen                                                                                                                              |
| ---- | ----------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 400  | lista de errores Zod                                                    | query desconocida, `limit` > 100, enum inválido                   | [`tracking-consolidated-query.schema.ts`](../../../app/src/modules/academic-tracking/schemas/tracking-consolidated-query.schema.ts) |
| 404  | `Tracking record "{id}" does not exist.` / `Not Found`                  | Ficha inexistente / ficha fuera del alcance                       | [`tracking-context.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L78)                |
| 404  | `Beneficiary "..." does not exist.`                                     | consulta por periodo, beneficiario inexistente                    | [`tracking-context.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L63)                |
| 404  | `Tracking record for beneficiary "..." in period "..." does not exist.` | sin ficha (no valida que el periodo exista)                       | [`tracking-records.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L156)               |
| 500  | `Consolidated tracking views are not available.`                        | falta `public.v_tracking_records`                                 | [`prisma-tracking-record.dao.ts`](../../../app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts#L592)                |
| 401  | Guard de autenticación                                                  | Sin Bearer válido, sesión inexistente/expirada o usuario inactivo | [`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)                             |
| 403  | Permiso insuficiente                                                    | El rol no tiene ninguno de los permisos de la ruta                | [`access.policy.ts`](../../../app/src/common/guards/access.policy.ts)                                                               |
| 429  | Throttler                                                               | Más de 100 peticiones por segundo                                 | [`throttle.ts`](../../../app/src/config/throttle.ts)                                                                                |

## Postcondiciones

Solo lectura. No se audita.

## Contrato de API

**Headers:** `Authorization: Bearer <jwt>`. **Cookies:** ninguna requerida. Sin body.

<a id="get-tracking-records"></a>

### `GET /api/v1/tracking-records`

| Query                                             | Tipo   | Restricciones                                               |
| ------------------------------------------------- | ------ | ----------------------------------------------------------- |
| `page`                                            | int    | ≥1, defecto 1                                               |
| `limit`                                           | int    | 1–100, defecto 20                                           |
| `periodId`, `iesId`, `programId`, `beneficiaryId` | string | 1–100                                                       |
| `status`                                          | enum   | `OPEN`, `CLOSURE_REQUESTED`, `CORRECTION_PENDING`, `CLOSED` |
| `academicStatus`                                  | enum   | `PASSED`, `FAILED`, `AT_RISK`, `IN_PROGRESS`                |
| `search`                                          | string | 1–150 (recortado)                                           |

`200`: cada elemento lleva los campos base de la ficha más `beneficiaryName`, `documentNumber`, `periodCode`, `programName`, `components`, `cutoffGrades`, `englishRecord`. `meta`: `page, limit, total, totalPages, hasNext, hasPrev`. También `400`, `401`, `403`, `429`, `500`.

```json
// GET /api/v1/tracking-records?status=OPEN&limit=1
{
  "data": [
    {
      "id": "tr-ficticio-1",
      "beneficiaryName": "Estudiante Ficticio",
      "documentNumber": "DOC-0000",
      "status": "OPEN",
      "academicStatus": "IN_PROGRESS"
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

<a id="get-tracking-record"></a>

### `GET /api/v1/tracking-records/{id}`

Path `id` (string 1–100). `200` ficha detallada; `400`, `401`, `403`, `404`, `429`, `500`.

<a id="get-record-by-period"></a>

### `GET /api/v1/beneficiaries/{beneficiaryId}/tracking-records/{periodId}`

Path `beneficiaryId`, `periodId` (string 1–100). `200` ficha detallada; `400`, `401`, `403`, `404`, `429`.

```json
// GET /api/v1/tracking-records/tr-ficticio-1 (extracto)
{
  "id": "tr-ficticio-1",
  "status": "OPEN",
  "estimatedGrade": 4.5,
  "finalGrade": null,
  "academicStatus": "IN_PROGRESS",
  "gradingModel": {
    "code": "M_FICTICIO",
    "modelType": "CUTOFFS",
    "scaleMin": 0,
    "scaleMax": 5,
    "components": [
      {
        "id": "cmp-1",
        "position": 1,
        "name": "Corte 1",
        "weightPct": 30,
        "required": true
      }
    ]
  },
  "cutoffGrades": [
    {
      "id": "cg-1",
      "componentId": "cmp-1",
      "grade": 4.5,
      "status": "SUBMITTED"
    }
  ],
  "englishRecord": null
}
```

## Modelo de respuesta

Definido en [`tracking-record-response.schema.ts`](../../../app/src/modules/academic-tracking/schemas/tracking-record-response.schema.ts#L92) y construido por [`tracking-record.mapper.ts`](../../../app/src/modules/academic-tracking/mapper/tracking-record.mapper.ts).

| Bloque           | Campos                                                                                                                                                                                                                                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ficha            | `id, iesId, beneficiaryId, periodId, programId, semester, versionId, estimatedGrade, finalGrade, normalizedGrade, academicStatus, attendancePct, failedSubjects, merits, observations, recommendations, returnComment, status, closedAt, createdAt, updatedAt`                                           |
| `gradingModel`   | `modelId, code, name, modelType, versionId, version, scaleMin, scaleMax, decimals, passingGrade, riskThreshold, periodicity, tracksAttendance, minAttendancePct, englishMode, englishPassingGrade, tracksMerits, tracksFailedSubjects, maxFailedSubjects, cutoffConfig, singleGradeConfig, components[]` |
| `cutoffGrades[]` | `id, trackingRecordId, componentId, grade, cumulativeGrade, progressPct, gradedOn, notGraded, notGradedReason, notes, status, correctionReason, registeredById, submittedAt, createdAt, updatedAt`                                                                                                       |
| `englishRecord`  | `id, trackingRecordId, applies, grade, passed, languageLevel, createdAt, updatedAt` o `null`                                                                                                                                                                                                             |

## Reglas de negocio

- **BR-TRK-030** Alcance: GLOBAL ve todo; operador su IES; estudiante sus propias fichas. Fuera de alcance: 404 en recursos, lista vacía en el listado ([`access.policy.ts`](../../../app/src/common/guards/access.policy.ts)).

## Componentes involucrados

`TrackingConsolidatedService`, `TrackingRecordsService`, `TrackingContextService`, `PrismaTrackingRecordDao`, `TrackingRecordMapper`, `ScopeService`.

## Seguridad

- **Roles:** ADMIN, SUPERVISOR, IES_OPERATOR, STUDENT (`reports:view`).
- **Validación:** SQL con parámetros; comodines de búsqueda escapados; paginación limitada.
- **Auditoría:** las lecturas no se auditan (F-TRK-019).
- **Riesgos:** el estudiante recibe borradores, observaciones, recomendaciones, notas internas y `registeredById` (F-TRK-011); enumeración por mensaje de 404 (F-TRK-001).

## Persistencia

Vistas `public.v_*` (unión de los esquemas IES, enums como texto), `public.grading_model_components`; lectura individual en `tracking_records`, `cutoff_grades`, `english_records`. Sin escrituras ni transacciones; listado y conteo se consultan en paralelo, sin instantánea común.

## Diagramas

```mermaid
flowchart LR
  ST["Secretaría, IES o Estudiante"] --> U1(["UC-063 Listar consolidado"])
  ST --> U2(["UC-064 Consultar ficha"])
```

```mermaid
sequenceDiagram
  actor U as Usuario
  participant C as Controller
  participant S as ConsolidatedService
  participant DB as PostgreSQL
  U->>C: "GET /api/v1/tracking-records"
  C->>S: findAll(query, user)
  S->>S: restringir al alcance
  S->>DB: SELECT y COUNT sobre vistas
  S->>DB: notas, inglés y componentes
  C-->>U: 200 data y meta
```

```mermaid
flowchart TD
  A["Query válida"] --> B{"Filtros compatibles con el alcance"}
  B -- "no" --> V["200 página vacía"]
  B -- "sí" --> C["Consultar vistas"] --> D["200"]
```

## Pruebas

- **Existentes:** [`e2e`](../../../app/test/academic-tracking.e2e-spec.ts) (401, aislamiento entre IES, estudiante con IES discordante, total global); [`integration`](../../../app/test/academic-tracking.integration-spec.ts) (listado y `search` en Postgres); [`records spec`](../../../app/src/modules/academic-tracking/services/tracking-records.service.spec.ts) (no crea, 404 fuera de alcance); [`mapper spec`](../../../app/src/modules/academic-tracking/mapper/tracking-record.mapper.spec.ts).
- **No cubiertos:** filtros `status`, `academicStatus`, `programId`; escape de comodines; paginación más allá de la primera página; 500 sin vistas; estudiante leyendo su ficha detallada.
- **Recomendados:** matriz de filtros contra Postgres.

## Trazabilidad

| Comportamiento      | Archivo                          | Clase o función          | Evidencia                                                                                       |
| ------------------- | -------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------- |
| Alcance del listado | tracking-consolidated.service.ts | `restrictToScope`        | [L37](../../../app/src/modules/academic-tracking/services/tracking-consolidated.service.ts#L37) |
| Filtros SQL         | prisma-tracking-record.dao.ts    | `buildConsolidatedWhere` | [L635](../../../app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts#L635)       |
| Ficha por periodo   | tracking-records.service.ts      | `findForPeriod`          | [L142](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L142)    |
