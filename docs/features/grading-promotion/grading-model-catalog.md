# Catálogo de modelos de calificación (plantillas, creación y consulta)

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- **UC:** UC-080, UC-081, UC-082
- **Dominio:** grading-promotion
- **Estado:** Implementado (con la salvedad F-GRP-001 sobre `riskThreshold`).

## Objetivo

Mantener el catálogo global (esquema `public`) de modelos de calificación que las IES pueden usar: sugerir plantillas, registrar un modelo con su versión 1 en borrador y consultar modelos y versiones.

## Actores

- Administrador (`ADMIN`): crea modelos.
- `IES_OPERATOR`: puede ver plantillas (tiene `grading-model:configure`), pero no crear.
- Cualquier usuario autenticado (incluidos `SUPERVISOR` y `STUDENT`): consulta modelos y versiones.

## Precondiciones

Sesión válida. Para crear: rol `ADMIN` y `code` no usado.

## Disparador

`GET /grading-model-templates`, `POST /grading-models`, `GET /grading-models[/{id}]`, `GET /grading-model-versions/{id}`.

## Ruta feliz (creación)

1. `POST /api/v1/grading-models` llega con `Authorization: Bearer` y `X-CSRF-Token`.
2. Autenticación (401), permiso `grading-model:configure` (403) y rate limit.
3. `createGradingModelSchema` valida el cuerpo (objeto estricto) (400).
4. `assertCatalogEditor`: solo `ADMIN` (403) ([`grading-models.service.ts`](../../../app/src/modules/grading-models/services/grading-models.service.ts#L47)).
5. `toContentInput` numera los componentes en el orden recibido y sustituye `riskThreshold` por `passingGrade` ([`version-content.input.ts`](../../../app/src/modules/grading-models/rules/version-content.input.ts#L11)).
6. `assertValidDraft` aplica las reglas de coherencia; devuelve 400 con la lista completa de problemas.
7. En una transacción: comprobación de código sin distinguir mayúsculas, alta de `grading_models` (código en mayúsculas, `active: true`), alta de la versión 1 `DRAFT` con configuración, componentes y reglas, y auditoría `CREATE` sobre `grading_models`.
8. Respuesta 201 con el modelo y el resumen de versiones; cabecera `Location`.

## Flujos alternativos

- **Plantillas:** devuelve M1, M2, M3, M4 y `AVERAGE` desde una constante en código, paginadas en memoria; cada `body` es un cuerpo válido de creación ([`grading-model-templates.ts`](../../../app/src/modules/grading-models/rules/grading-model-templates.ts#L63)).
- **Listado:** filtro por `modelType` y `search` (código o nombre, sin distinguir mayúsculas), ordenado por código; las versiones de la página se cargan en una sola consulta.
- **Detalle de modelo / versión:** el modelo devuelve resúmenes de versiones; la versión devuelve el contenido completo.

## Flujos de excepción

| HTTP | Mensaje                                                              | Condición                                 | Origen                                                                                                   |
| ---- | -------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 400  | errores Zod                                                          | cuerpo, query o id inválidos              | schemas                                                                                                  |
| 400  | lista de problemas (p. ej. `passingGrade must be within the scale.`) | contenido incoherente                     | [`version-content.rules.ts`](../../../app/src/modules/grading-models/rules/version-content.rules.ts#L43) |
| 401  | —                                                                    | sin token o sesión                        | guard global                                                                                             |
| 403  | `Only an administrator can edit the grading model catalog.`          | operador crea un modelo                   | `grading-models.service.ts:47`                                                                           |
| 403  | `Invalid or missing CSRF token`                                      | escritura sin token CSRF                  | [`csrf.ts`](../../../app/src/config/csrf.ts)                                                             |
| 404  | `Grading model "{id}" does not exist.`                               | modelo inexistente                        | `grading-models.service.ts:196`                                                                          |
| 404  | `Grading model version "{id}" does not exist.`                       | versión inexistente                       | `grading-models.service.ts:212`                                                                          |
| 409  | `A grading model with code "{CODE}" already exists.`                 | código repetido (servicio o índice único) | `grading-models.service.ts:273`, `prisma-grading-model.dao.ts:63`                                        |

## Postcondiciones

Modelo creado con una versión `DRAFT`, aún no asignable a ninguna IES.

## Contrato de API

Comunes: `Authorization: Bearer <token>`; en escrituras `X-CSRF-Token` y cookies `csrf_client`/`csrf_token` (prefijo `__Host-` en producción). Errores con formato Nest `{statusCode, message, error}`.

### GET /api/v1/grading-model-templates

Permiso `grading-model:configure`. Query: `page` (entero ≥1, def. 1), `limit` (1–100, def. 20). 200: `{data:[{key,title,description,body}], meta}`. Códigos 200/400/401/403.

### POST /api/v1/grading-models

Permiso `grading-model:configure` + rol `ADMIN`. Códigos 201/400/401/403/409.

| Campo                                        | Tipo y restricción                                                                                                                   | Defecto                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| `code`                                       | string 1–50, `^[A-Za-z0-9_-]+$`                                                                                                      | obligatorio             |
| `name`                                       | string 1–200                                                                                                                         | obligatorio             |
| `modelType`                                  | `SINGLE_GRADE` \| `CUTOFFS`                                                                                                          | obligatorio             |
| `scaleMin`                                   | número, solo `0`                                                                                                                     | obligatorio             |
| `scaleMax`                                   | 0.01–100, ≤2 decimales                                                                                                               | obligatorio             |
| `decimals`                                   | entero 0–2                                                                                                                           | 1                       |
| `passingGrade`                               | 0–999.99, dentro de la escala                                                                                                        | obligatorio             |
| `riskThreshold`                              | 0–999.99 o null (se ignora, ver F-GRP-001)                                                                                           | null                    |
| `periodicity`                                | `SEMIANNUAL`\|`QUARTERLY`\|`FOUR_MONTH`\|`ANNUAL`                                                                                    | obligatorio             |
| `tracksAttendance` / `minAttendancePct`      | boolean / 0–100 o null                                                                                                               | false / null            |
| `englishMode` / `englishPassingGrade`        | `NOT_APPLICABLE`\|`CURRICULAR`\|`EXTRACURRICULAR` / nota o null                                                                      | `NOT_APPLICABLE` / null |
| `tracksMerits`                               | boolean                                                                                                                              | false                   |
| `tracksFailedSubjects` / `maxFailedSubjects` | boolean / entero 0–99 o null                                                                                                         | false / null            |
| `cutoffConfig`                               | `{gradeType: WEIGHTED\|CUMULATIVE\|PROGRESS, projectProgress: bool\|null, missingCutoffPolicy: EXCLUDE\|ZERO (def. EXCLUDE)}` o null | null                    |
| `singleGradeConfig`                          | `{mode: DIRECT\|AVERAGE, averageType?: SIMPLE\|WEIGHTED\|null}` o null                                                               | null                    |
| `components`                                 | array ≥1 de `{name 1–100, weightPct >0 ≤100 o null, required (def. true)}`                                                           | obligatorio             |
| `promotionRules`                             | ≤5 de `{indicator 1–100, operator < <= > >= = !=, value ±99999.99, blocking (def. true)}`                                            | []                      |
| `riskRules`                                  | ≤5 de `{dimension, indicator, operator, value, level, weight 0–100 o null}`                                                          | []                      |

```json
{
  "code": "demo_single",
  "name": "Nota final demo",
  "modelType": "SINGLE_GRADE",
  "scaleMin": 0,
  "scaleMax": 5,
  "passingGrade": 3,
  "periodicity": "SEMIANNUAL",
  "singleGradeConfig": { "mode": "DIRECT" },
  "components": [{ "name": "Final" }]
}
```

```json
{
  "id": "00000000-0000-4000-8000-000000000001",
  "code": "DEMO_SINGLE",
  "name": "Nota final demo",
  "modelType": "SINGLE_GRADE",
  "active": true,
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z",
  "versions": [
    {
      "id": "00000000-0000-4000-8000-000000000002",
      "version": 1,
      "status": "DRAFT",
      "publishedAt": null,
      "createdAt": "2026-01-01T00:00:00.000Z"
    }
  ]
}
```

### GET /api/v1/grading-models

Cualquier autenticado. Query: `page`, `limit`, `modelType?`, `search?` (1–150). 200: página de modelos con `versions`. Códigos 200/400/401/403.

### GET /api/v1/grading-models/{id}

Cualquier autenticado. Path `id` (1–100, sin espacios al borde). 200 modelo; 404.

### GET /api/v1/grading-model-versions/{id}

Cualquier autenticado. 200: `id, model, version, sourceVersionId, status, publishedById, publishedAt`, contenido (campos de la tabla), `components[{id,position,…}]`, `promotionRules[{id,…}]`, `riskRules[{id,…}]`, `createdAt`, `updatedAt`. 404.

## Reglas de negocio

- **BR-GRP-001** Solo `ADMIN` edita el catálogo (`grading-models.service.ts:47`).
- **BR-GRP-002** Código único sin distinguir mayúsculas, guardado en mayúsculas (`grading-models.service.ts:75`, `:267`).
- **BR-GRP-003** Todo modelo nace con versión 1 `DRAFT` (`:81`).
- **BR-GRP-004** `scaleMin < scaleMax`; `passingGrade` y `riskThreshold` dentro de la escala (`version-content.rules.ts:109`).
- **BR-GRP-005** Asistencia, inglés y materias perdidas llevan valor solo si se controlan (`:128`).
- **BR-GRP-006** La configuración concuerda con `modelType`: `CUTOFFS` exige `cutoffConfig` y `projectProgress` solo con `PROGRESS`; `DIRECT` tiene una nota; `AVERAGE` exige `averageType` y 2–5 notas (`:172`–`:225`).
- **BR-GRP-007** Nombres de componente únicos, 1–6 cortes, pesos solo en modelos ponderados (`:227`).
- **BR-GRP-008** Las reglas de riesgo usan indicadores conocidos y no asignan `NO_DATA` (`:158`).
- **BR-GRP-009** Máximo 5 reglas de promoción y 5 de riesgo, escala hasta 100 y dos decimales (`version-content.schema.ts:14`, `:107`).
- **BR-GRP-010** Al crear o editar, `riskThreshold = passingGrade` (`version-content.input.ts:11`).

## Componentes involucrados

`GradingModelsController`, `GradingModelsService`, `GradingModelDao` → `PrismaGradingModelDao` ([`grading-models.module.ts`](../../../app/src/modules/grading-models/grading-models.module.ts#L32), persistencia real), `GradingModelMapper`, `AuditLogger`, `TransactionRunner`.

## Seguridad

- Authn: JWT + sesión. Authz: deny-by-default; `grading-model:configure` en plantillas y escrituras, `@Can.Anyone()` en lecturas.
- Alcance: catálogo global, sin filtro por IES. Cualquier autenticado ve también borradores y `publishedById` (F-GRP-025).
- Abuso: solo el límite global (100 solicitudes/s por cuenta).
- Auditoría: `CREATE` en la misma transacción (no usa `AuditInterceptor`).

## Persistencia

`grading_models`, `grading_model_versions`, `cutoff_configs`, `single_grade_configs`, `grading_model_components`, `promotion_rules`, `risk_rules`. Índices únicos: `code`, `(grading_model_id, version)`, `(version_id, position)`. CHECK de escala, decimales, atributos opcionales y posiciones 1–6. La violación del índice de código se traduce a 409 para peticiones concurrentes.

## Diagramas

```mermaid
flowchart LR
  A["Administrador"] --> C["UC-081 Crear modelo"]
  A --> P["UC-080 Ver plantillas"]
  O["Operador IES"] --> P
  U["Usuario autenticado"] --> Q["UC-082 Consultar catálogo"]
```

```mermaid
sequenceDiagram
  participant A as Admin
  participant C as Controller
  participant S as Service
  participant D as PostgreSQL
  A->>C: POST /api/v1/grading-models
  C->>S: create(dto, user)
  S->>S: validar rol y contenido
  S->>D: BEGIN, buscar código
  S->>D: insertar modelo, versión 1 y auditoría
  D-->>S: COMMIT
  S-->>A: 201
```

```mermaid
flowchart TD
  I["Petición"] --> Z{"Zod válido"}
  Z -- No --> E400["400"]
  Z -- Sí --> R{"Es ADMIN"}
  R -- No --> E403["403"]
  R -- Sí --> V{"Contenido coherente"}
  V -- No --> E400
  V -- Sí --> K{"Código libre"}
  K -- No --> E409["409"]
  K -- Sí --> OK["201"]
```

El ciclo de vida de la versión está en [versionado](grading-model-versioning.md).

## Pruebas

- Existentes: [`version-content.rules.spec.ts`](../../../app/src/modules/grading-models/rules/version-content.rules.spec.ts) (plantillas y reglas), [`grading-models.spec.ts`](../../../app/src/modules/grading-models/services/grading-models.spec.ts) (creación, duplicado, rol, listado), [`grading-model.mapper.spec.ts`](../../../app/src/modules/grading-models/mapper/grading-model.mapper.spec.ts), [`grading-models.e2e-spec.ts`](../../../app/test/grading-models.e2e-spec.ts) (401, plantillas, 400, 409, operador; DAO en memoria), [`grading-models.integration-spec.ts`](../../../app/test/grading-models.integration-spec.ts) (plantillas en PostgreSQL).
- No cubiertos: filtro `modelType` y búsqueda en PostgreSQL; creación concurrente con el mismo código; estudiante consultando borradores.
- Recomendados: los anteriores y una prueba de contrato que documente el tratamiento de `riskThreshold`.

## Trazabilidad

| Comportamiento             | Archivo                                                                                                        | Clase o función  | Evidencia                         |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------------- | --------------------------------- |
| Plantillas paginadas       | [`grading-models.service.ts`](../../../app/src/modules/grading-models/services/grading-models.service.ts#L183) | `findTemplates`  | `slice` sobre constante           |
| Alta atómica               | misma                                                                                                          | `create`         | `transactions.run`                |
| `riskThreshold` sustituido | [`version-content.input.ts`](../../../app/src/modules/grading-models/rules/version-content.input.ts#L11)       | `toContentInput` | `riskThreshold: dto.passingGrade` |
| Consulta libre             | [`grading-models.controller.ts`](../../../app/src/modules/grading-models/grading-models.controller.ts#L110)    | `findAll`        | `@Can.Anyone()`                   |
