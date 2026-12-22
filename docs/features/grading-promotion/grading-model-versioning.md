# Edición, publicación y revisión de versiones de modelos

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- **UC:** UC-083, UC-084, UC-085
- **Dominio:** grading-promotion
- **Estado:** Implementado. El estado `ARCHIVED` y la desactivación de modelos no tienen endpoint (No implementado, F-GRP-022).

## Objetivo

Editar un borrador, publicarlo (queda congelado) y crear una nueva revisión a partir de la última versión publicada.

## Actores

Administrador. Cualquier otro rol recibe 403.

## Precondiciones

Versión existente. Editar y publicar exigen estado `DRAFT`; revisar exige que el origen sea `PUBLISHED` y sea la versión de número más alto.

## Disparador

`PATCH /grading-model-versions/{id}`, `POST /grading-model-versions/{id}/publish`, `POST /grading-model-versions`.

## Ruta feliz (publicación)

1. `POST /api/v1/grading-model-versions/{id}/publish`.
2. Autenticación, permiso `grading-model:configure`, CSRF y validación del `id`.
3. `assertCatalogEditor` (solo `ADMIN`).
4. En transacción: cargar versión y modelo, `assertIsDraft`, `assertPublishable` (reglas de borrador más pesos completos que suman exactamente 100).
5. `status = PUBLISHED`, `publishedById`, `publishedAt`.
6. Los disparadores de PostgreSQL vuelven a comprobar configuración, número de componentes y pesos.
7. Auditoría `STATUS_CHANGE` y respuesta 200 con la versión.

## Flujos alternativos

- **Editar borrador:** reemplazo completo. Se borran componentes, configuraciones y reglas y se recrean con nuevos `id`; los campos omitidos toman su valor por defecto. Auditoría `UPDATE` con valor anterior y nuevo.
- **Nueva revisión:** copia el contenido del origen (identificadores nuevos) como `DRAFT` con `version + 1` y `sourceVersionId`; auditoría `CREATE` con `reason`. Las asignaciones vigentes no cambian. La copia conserva el `riskThreshold` almacenado.

## Flujos de excepción

| HTTP | Mensaje                                                                                              | Condición                                                                                                  | Origen                                    |
| ---- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| 400  | lista de problemas                                                                                   | contenido incoherente o incompleto                                                                         | `version-content.rules.ts:43`             |
| 400  | `Every weighted component needs a weightPct.` / `The weights must add up to 100 (they add up to N).` | pesos                                                                                                      | `version-content.rules.ts:94`, `:101`     |
| 403  | `Only an administrator can edit the grading model catalog.`                                          | rol distinto                                                                                               | `grading-models.service.ts:47`            |
| 404  | `Grading model version "{id}" does not exist.`                                                       | id desconocido                                                                                             | `grading-models.service.ts:212`           |
| 409  | `Version N is PUBLISHED: only a DRAFT can change. Create a new version instead.`                     | no es borrador                                                                                             | `grading-models.service.ts:281`           |
| 409  | `Only the latest published version can be revised.`                                                  | origen no publicado o no es el último                                                                      | `grading-models.service.ts:126`           |
| 409  | `A revision already exists for this grading model version.`                                          | revisión concurrente                                                                                       | `prisma-grading-model.dao.ts:135`         |
| 500  | error interno                                                                                        | carrera entre dos publicaciones o edición y publicación que choca con un disparador (F-GRP-016, potencial) | `grading-model-publication.service.ts:35` |

## Postcondiciones

Versión `PUBLISHED` inmutable y asignable, o nuevo borrador independiente.

## Contrato de API

Cabeceras y formato de error: ver [catálogo](grading-model-catalog.md#contrato-de-api). Permiso `grading-model:configure` + rol `ADMIN`.

### PATCH /api/v1/grading-model-versions/{id}

Cuerpo: el contenido de versión (todos los campos de `POST /grading-models` salvo `code`, `name`, `modelType`; enviarlos produce 400 por objeto estricto). 200 `VersionResponse`. Códigos 200/400/401/403/404/409.

```json
{
  "scaleMin": 0,
  "scaleMax": 5,
  "passingGrade": 3,
  "periodicity": "SEMIANNUAL",
  "cutoffConfig": { "gradeType": "WEIGHTED" },
  "components": [
    { "name": "Corte 1", "weightPct": 50 },
    { "name": "Corte 2", "weightPct": 50 }
  ]
}
```

### POST /api/v1/grading-model-versions/{id}/publish

Sin cuerpo. 200 `VersionResponse` con `status: "PUBLISHED"`. Códigos 200/400/401/403/404/409.

### POST /api/v1/grading-model-versions

Cuerpo estricto: `sourceVersionId` (1–100), `reason` (1–500). 201 `VersionResponse` y `Location`. Códigos 201/400/401/403/404/409.

```json
{
  "sourceVersionId": "00000000-0000-4000-8000-000000000002",
  "reason": "Ajuste para el próximo periodo"
}
```

```json
{
  "id": "00000000-0000-4000-8000-000000000003",
  "version": 2,
  "status": "DRAFT",
  "sourceVersionId": "00000000-0000-4000-8000-000000000002"
}
```

(respuesta abreviada)

## Reglas de negocio

- **BR-GRP-011** Solo un `DRAFT` se edita o publica (`grading-models.service.ts:281`).
- **BR-GRP-012** En modelos ponderados todos los componentes tienen peso y suman exactamente 100 (`version-content.rules.ts:85`).
- **BR-GRP-013** La base congela la versión publicada (solo admite pasar a `ARCHIVED`) y sus componentes y configuraciones ([`migration.sql`](../../../app/prisma/migrations/20261215000000_grading_rules/migration.sql#L14)). Las tablas `promotion_rules` y `risk_rules` no tienen ese disparador (F-GRP-017).
- **BR-GRP-014** Solo se revisa la última versión publicada y sin borrador posterior (`grading-models.service.ts:122`).

## Componentes involucrados

`GradingModelsController`, `GradingModelsService`, `GradingModelPublicationService`, `PrismaGradingModelDao`, `AuditLogger`.

## Seguridad

Authn JWT + sesión; permiso y además rol `ADMIN` en el servicio (el operador con `grading-model:configure` queda fuera). Catálogo global sin alcance por IES. Auditoría transaccional. Sin límite específico.

## Persistencia

Escribe `grading_model_versions` y tablas hijas en una transacción. `replaceContent` hace borrado y alta. Concurrencia: índice único `(grading_model_id, version)` protege la revisión; publicación y edición no usan bloqueo explícito, solo los disparadores (`FOR SHARE` sobre la versión).

## Diagramas

```mermaid
flowchart LR
  A["Administrador"] --> E["UC-083 Editar borrador"]
  A --> P["UC-084 Publicar"]
  A --> R["UC-085 Nueva revisión"]
```

```mermaid
sequenceDiagram
  participant A as Admin
  participant S as PublicationService
  participant D as PostgreSQL
  A->>S: POST publish
  S->>D: BEGIN, leer versión y modelo
  S->>S: assertIsDraft y assertPublishable
  S->>D: update status, disparadores de publicación
  S->>D: auditoría STATUS_CHANGE
  D-->>S: COMMIT
  S-->>A: 200
```

```mermaid
flowchart TD
  I["Publicar"] --> R{"ADMIN"}
  R -- No --> E403["403"]
  R -- Sí --> X{"Existe"}
  X -- No --> E404["404"]
  X -- Sí --> D{"Es DRAFT"}
  D -- No --> E409["409"]
  D -- Sí --> V{"Completa y pesos 100"}
  V -- No --> E400["400"]
  V -- Sí --> OK["PUBLISHED"]
```

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> DRAFT: editar
  DRAFT --> PUBLISHED: publicar
  PUBLISHED --> ARCHIVED: solo en base de datos
  PUBLISHED --> [*]
```

## Pruebas

- Existentes: `grading-models.spec.ts` (editar, publicar, no reeditar, pesos), `grading-models.e2e-spec.ts` (revisión única, operador 403, 409), `grading-models.integration-spec.ts` (revisiones simultáneas, congelación de componentes).
- No cubiertos: publicaciones concurrentes; edición concurrente con publicación; escritura directa en reglas de una versión publicada.
- Recomendados: las anteriores contra PostgreSQL.

## Trazabilidad

| Comportamiento     | Archivo                                                                                                                             | Clase o función  | Evidencia        |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ---------------- |
| Publicación        | [`grading-model-publication.service.ts`](../../../app/src/modules/grading-models/services/grading-model-publication.service.ts#L32) | `publish`        | `changeStatus`   |
| Edición            | [`grading-models.service.ts`](../../../app/src/modules/grading-models/services/grading-models.service.ts#L229)                      | `updateDraft`    | `replaceContent` |
| Revisión           | [`grading-models.service.ts`](../../../app/src/modules/grading-models/services/grading-models.service.ts#L108)                      | `revise`         | `version + 1`    |
| Reemplazo de hijos | [`prisma-grading-model.dao.ts`](../../../app/src/modules/grading-models/dao/prisma-grading-model.dao.ts#L190)                       | `replaceContent` | `deleteMany`     |
