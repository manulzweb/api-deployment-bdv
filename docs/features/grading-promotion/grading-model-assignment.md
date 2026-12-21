# Asignación de modelos a IES y programas

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- **UC:** UC-086, UC-087
- **Dominio:** grading-promotion
- **Estado:** Parcialmente implementado: la decisión `KEEP`/`REQUEST_REVIEW` solo se registra en auditoría, sin efecto distinto (F-GRP-005).

## Objetivo

Poner en vigencia una versión publicada desde un periodo, para toda una IES o un programa, y consultar el historial.

## Actores

`ADMIN`; `IES_OPERATOR` de la propia IES si esta tiene `delegatesGradingModel`. Consultan también `SUPERVISOR` (y el operador sin delegación, en su IES).

## Precondiciones

IES visible; versión `PUBLISHED`; periodo existente; ningún periodo cerrado (global o para la IES) con inicio igual o posterior; inicio estrictamente posterior a toda asignación del mismo destino; el programa pertenece a la IES.

## Disparador

`POST /ies/{iesId}/grading-model-assignments`; `GET` de lista y detalle.

## Ruta feliz

1. Petición con Bearer y CSRF; permiso `grading-model:configure`; validación Zod.
2. `IesService.findOne` aplica alcance (404) ([`grading-model-assignments.service.ts`](../../../app/src/modules/grading-models/services/grading-model-assignments.service.ts#L63)).
3. `assertCanConfigureGradingModel` (403 si no es `ADMIN` ni operador delegado).
4. Transacción: programa de la IES; versión existente y publicada; periodo; sin periodos cerrados desde su inicio; inicio posterior a las asignaciones previas del mismo destino.
5. La asignación abierta anterior recibe `toPeriodId` = nuevo periodo (auditoría `UPDATE`).
6. Alta con `toPeriodId: null`.
7. `realignOpenRecords`: en el esquema de la IES bloquea los seguimientos `OPEN`/`CORRECTION_PENDING` de periodos `OPEN` con inicio ≥ el nuevo y otra versión (una asignación por programa tiene precedencia sobre la institucional); cambia `version_id` en los que no tienen notas.
8. Si alguno tiene notas y falta `gradedRecords` o `reason`: 409 y reversión total.
9. Auditoría `CREATE` en `ies_grading_models` (incluye `records` y `gradedRecords`).
10. Tras el commit: `handleGradingModelPublished` activa la IES si está `DRAFT` y se publica `grading-model.assigned` (no se encontró suscriptor en este módulo).
11. 201 con la asignación y `Location`.

## Flujos alternativos

- Asignación por programa: historial independiente del institucional.
- Lista paginada (más recientes primero) y detalle; una asignación de otra IES responde 404.

## Flujos de excepción

| HTTP | Mensaje                                                                                    | Condición                                           | Origen (`grading-model-assignments.service.ts` salvo indicación) |
| ---- | ------------------------------------------------------------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------- |
| 400  | errores Zod                                                                                | cuerpo inválido                                     | `create-assignment.schema.ts`                                    |
| 403  | denegación de política                                                                     | operador sin delegación                             | `access.policy.ts` (`canConfigureGradingModel`)                  |
| 404  | `Not Found`                                                                                | IES fuera de alcance                                | `scope.service.ts:38`                                            |
| 404  | `Program "{id}" does not exist in IES "{iesId}".`                                          | programa ajeno                                      | `:173`                                                           |
| 404  | `Grading model assignment "{id}" does not exist in IES "{iesId}".`                         | detalle ajeno                                       | `:99`                                                            |
| 409  | `Version N is DRAFT: only a PUBLISHED version can be put in force.`                        | versión no publicada                                | `:269`                                                           |
| 409  | `Period "{code}" is closed for this IES: …Reopen it first.`                                | periodo cerrado                                     | `:194`                                                           |
| 409  | `The IES already has a grading model from period "{code}": a new one must start after it.` | inicio no posterior                                 | `:208`                                                           |
| 409  | `The IES already has a grading model starting in that period.`                             | índice único                                        | `prisma-grading-model-assignment.dao.ts:16`                      |
| 409  | `Graded records require an explicit KEEP or REQUEST_REVIEW decision and reason.`           | registros con notas                                 | `:143`                                                           |
| 500  | —                                                                                          | fallo de activación posterior al commit (F-GRP-006) | `:251`                                                           |

## Postcondiciones

Una asignación abierta por destino; seguimientos sin notas migrados; IES `ACTIVE` si era borrador.

## Contrato de API

Cabeceras y errores: ver [catálogo](grading-model-catalog.md#contrato-de-api).

### POST /api/v1/ies/{iesId}/grading-model-assignments

| Campo (estricto) | Tipo                       | Defecto     |
| ---------------- | -------------------------- | ----------- |
| `versionId`      | string 1–100               | obligatorio |
| `fromPeriodId`   | string 1–100               | obligatorio |
| `programId`      | string o null              | null        |
| `gradedRecords`  | `KEEP` \| `REQUEST_REVIEW` | opcional    |
| `reason`         | string 1–500 o null        | null        |

Códigos 201/400/401/403/404/409.

```json
{
  "versionId": "00000000-0000-4000-8000-000000000002",
  "fromPeriodId": "00000000-0000-4000-8000-000000000010"
}
```

```json
{
  "id": "00000000-0000-4000-8000-000000000020",
  "iesId": "00000000-0000-4000-8000-000000000030",
  "programId": null,
  "versionId": "00000000-0000-4000-8000-000000000002",
  "fromPeriodId": "00000000-0000-4000-8000-000000000010",
  "toPeriodId": null,
  "reason": null,
  "registeredById": "00000000-0000-4000-8000-000000000040",
  "registeredAt": "2026-01-01T00:00:00.000Z"
}
```

### GET /api/v1/ies/{iesId}/grading-model-assignments

`@Can.Anyone()` con alcance por IES. Query `page`, `limit`. 200 `{data, meta}`; 404 fuera de alcance (incluye estudiantes).

### GET /api/v1/ies/{iesId}/grading-model-assignments/{id}

200 asignación; 404.

## Reglas de negocio

- **BR-GRP-015** Configura `ADMIN`, u operador de la IES si esta delega (`access.policy.ts`, `canConfigureGradingModel`).
- **BR-GRP-016** Solo versiones `PUBLISHED` (`:269`; disparador `bdv_ies_grading_model_valid`).
- **BR-GRP-017** La asignación no puede cubrir periodos cerrados (`:184`).
- **BR-GRP-018** Empieza después de toda asignación previa del mismo destino (`:200`).
- **BR-GRP-019** La asignación abierta se cierra en el inicio de la nueva (`:216`).
- **BR-GRP-020** El programa pertenece a la IES (`:165`).
- **BR-GRP-021** Seguimientos abiertos con notas exigen decisión y motivo (`:139`).
- **BR-GRP-022** Seguimientos sin notas pasan a la nueva versión; la asignación por programa prevalece (`prisma-grading-model-assignment.dao.ts:44`).
- **BR-GRP-023** La primera asignación activa una IES `DRAFT` ([`ies.service.ts`](../../../app/src/modules/ies/ies.service.ts#L126)).

## Componentes involucrados

`GradingModelAssignmentsController`, `GradingModelAssignmentsService`, `PrismaGradingModelAssignmentDao`, `PrismaClosedPeriodDao` (persistencia real, [`grading-models.module.ts`](../../../app/src/modules/grading-models/grading-models.module.ts#L33)), `IesService`, `AcademicPeriodsService`, `ProgramsService`, `ScopeService`, `AssignedGradingModelAvailability`.

## Seguridad

JWT + sesión; permiso; alcance por IES (404) antes de la política de delegación (403). El SQL con nombre de esquema valida `^ies_[a-z0-9_]{2,40}$` y parametriza el resto. Auditoría con `iesId` y motivo. Sin límite específico.

## Persistencia

`ies_grading_models` (único `(ies_id, program_id, from_period_id)` con `NULLS NOT DISTINCT`), `tracking_records` del tenant (`SELECT … FOR UPDATE`), `audit_logs`, `ies`. No hay bloqueo sobre la asignación vigente: dos altas simultáneas con periodos distintos podrían dejar dos abiertas (F-GRP-007, potencial).

## Diagramas

```mermaid
flowchart LR
  A["Administrador"] --> G["UC-086 Asignar versión"]
  O["Operador delegado"] --> G
  A --> Q["UC-087 Consultar asignaciones"]
  O --> Q
  S["Supervisor"] --> Q
```

```mermaid
sequenceDiagram
  participant U as Usuario
  participant S as AssignmentsService
  participant D as PostgreSQL
  participant I as IesService
  U->>S: POST asignación
  S->>I: findOne con alcance
  S->>D: BEGIN, validaciones
  S->>D: cerrar anterior y crear nueva
  S->>D: realinear seguimientos abiertos
  S->>D: auditoría y COMMIT
  S->>I: handleGradingModelPublished
  S-->>U: 201
```

```mermaid
flowchart TD
  I["Petición"] --> A{"IES visible"}
  A -- No --> E404["404"]
  A -- Sí --> C{"Puede configurar"}
  C -- No --> E403["403"]
  C -- Sí --> V{"Publicada, periodo libre y posterior"}
  V -- No --> E409["409"]
  V -- Sí --> G{"Notas sin decisión"}
  G -- Sí --> E409
  G -- No --> OK["201"]
```

## Pruebas

- Existentes: `grading-models.spec.ts` (activación, cierre, programa, periodos cerrados, alcance), `grading-models.e2e-spec.ts` (delegación, 404/403, decisión sobre notas con DAO en memoria), `grading-models.integration-spec.ts` (activación y periodos cerrados en PostgreSQL).
- No cubiertos: `realignOpenRecords` contra PostgreSQL con esquema de IES y notas; altas concurrentes; fallo de activación.
- Recomendados: integración de la realineación por programa e institucional.

## Trazabilidad

| Comportamiento    | Archivo                                                                                                                              | Clase o función      | Evidencia                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------- | ------------------------- |
| Orquestación      | [`grading-model-assignments.service.ts`](../../../app/src/modules/grading-models/services/grading-model-assignments.service.ts#L106) | `register`           | secuencia de validaciones |
| Realineación      | [`prisma-grading-model-assignment.dao.ts`](../../../app/src/modules/grading-models/dao/prisma-grading-model-assignment.dao.ts#L26)   | `realignOpenRecords` | SQL `FOR UPDATE`          |
| Periodos cerrados | [`prisma-closed-period.dao.ts`](../../../app/src/modules/grading-models/dao/prisma-closed-period.dao.ts#L15)                         | `findStartingFrom`   | estado o `closed`         |
| Disponibilidad    | [`grading-model-availability.adapter.ts`](../../../app/src/modules/grading-models/grading-model-availability.adapter.ts#L13)         | `hasPublishedModel`  | `existsForIes`            |
