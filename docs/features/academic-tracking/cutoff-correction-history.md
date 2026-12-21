# Corrección de notas enviadas e historial

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Fuente: código. [Índice de API](../../api/academic-tracking.md).

## Identificación

- **Casos de uso:** [UC-066](../../use-cases/academic-tracking/UC-066-correct-submitted-grade.md), [UC-067](../../use-cases/academic-tracking/UC-067-view-grade-history.md)
- **Dominio:** academic-tracking · **Estado:** Implementado (con el defecto F-TRK-002)

## Objetivo

Corregir una nota `SUBMITTED` con motivo obligatorio y consultar su historial desde la auditoría.

## Actores

Operador IES (corrige); Administrador, Supervisor, Operador IES y Estudiante (historial).

## Precondiciones

Nota de la ficha; para corregir: `SUBMITTED`, ficha editable y periodo escribible.

## Disparador

`PATCH .../cutoff-grades/{cutoffId}` o `GET .../cutoff-grades/{cutoffId}/history`.

## Ruta feliz (corrección)

1. Petición con `correctionReason` y los valores a cambiar.
2. Pipeline común: middleware CSRF en escrituras ([`csrf.ts`](../../../app/src/config/csrf.ts)), JWT EdDSA + sesión y usuario `ACTIVE` leídos de BD ([`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)), límite de 100 peticiones/s por cuenta o IP ([`throttle.ts`](../../../app/src/config/throttle.ts)), `@RequirePermission` (deny-by-default) y validación Zod ([`app.setup.ts`](../../../app/src/app.setup.ts)). Permiso `tracking-record:create`.
3. Alcance, periodo escribible, versión y periodo.
4. Transacción con bloqueo de ficha; nota existente, `SUBMITTED` y motivo distinto del anterior.
5. Fusiona valores nuevos con los guardados ([`mergeCorrectionInput`](../../../app/src/modules/academic-tracking/services/tracking-cutoff-grades.service.ts#L430)) y valida como envío.
6. En BD: primero `DRAFT` + motivo, después valores + `SUBMITTED` (exigido por el trigger).
7. Recalcula, audita `UPDATE` con motivo, evalúa riesgo, publica evento, responde `200`.

Historial: valida alcance y pertenencia de la nota, lee `public.audit_logs` (`entity='cutoff_grades'`) en orden ascendente, añade el nombre del usuario y convierte los valores anterior/nuevo.

## Flujos alternativos

- Pasar a `notGraded` borra nota y avance; enviar una nota nueva desactiva `notGraded`.
- Un cuerpo con solo `correctionReason` es válido: no cambia valores y deja auditoría.
- En modelos no acumulados, enviar solo `cumulativeGrade` (o en acumulados solo `grade`) **no cambia la nota**: se conserva el valor anterior del otro campo y responde 200 (F-TRK-002).

## Flujos de excepción

| HTTP | Mensaje                                                                      | Condición                                                         | Origen                                                                                                                |
| ---- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 400  | errores Zod o de validación de nota                                          | ver [registro](cutoff-grades.md#flujos-de-excepción)              | [`correct-cutoff-grade.schema.ts`](../../../app/src/modules/academic-tracking/schemas/correct-cutoff-grade.schema.ts) |
| 404  | `Tracking record "{id}" does not exist.` / `Not Found`                       | Ficha inexistente / ficha fuera del alcance                       | [`tracking-context.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L78)  |
| 404  | `Cutoff grade does not exist.`                                               | corrección de nota ajena o inexistente                            | [L111](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L111)                            |
| 404  | `Cutoff grade "..." does not belong to tracking record "...".`               | historial                                                         | [`tracking-records.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L173) |
| 409  | `Only a SUBMITTED cutoff grade requires a correction flow.`                  | nota en borrador                                                  | [L114](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L114)                            |
| 409  | `The new correction reason must differ from the previous correction reason.` | mismo motivo                                                      | [L122](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L122)                            |
| 409  | periodo no escribible o ficha no editable                                    | igual que en registro                                             | [L61](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L61)                              |
| 401  | Guard de autenticación                                                       | Sin Bearer válido, sesión inexistente/expirada o usuario inactivo | [`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)               |
| 403  | Permiso insuficiente                                                         | El rol no tiene ninguno de los permisos de la ruta                | [`access.policy.ts`](../../../app/src/common/guards/access.policy.ts)                                                 |
| 429  | Throttler                                                                    | Más de 100 peticiones por segundo                                 | [`throttle.ts`](../../../app/src/config/throttle.ts)                                                                  |
| 403  | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`)                 | Escritura sin token CSRF válido                                   | [`csrf.ts`](../../../app/src/config/csrf.ts#L45)                                                                      |

(El 403 por CSRF aplica solo al `PATCH`.)

## Postcondiciones

Nota `SUBMITTED` con `correctionReason`; los valores previos quedan en la auditoría. El historial no modifica nada.

## Contrato de API

<a id="patch-cutoff-grade"></a>

### `PATCH /api/v1/tracking-records/{id}/cutoff-grades/{cutoffId}`

**Headers:** `Authorization: Bearer <jwt>`, `X-CSRF-Token: <token>` (de `GET /api/v1/csrf-token`), `Content-Type: application/json`. **Cookies:** `csrf_client` y `csrf_token` (prefijo `__Host-` en producción). Path `id`, `cutoffId` (string 1–100).

| Campo                       | Tipo          | Restricciones         |
| --------------------------- | ------------- | --------------------- |
| `correctionReason`          | string        | requerido, 1–500      |
| `grade`, `cumulativeGrade`  | number o null | 0–999.99, 2 decimales |
| `progressPct`               | number o null | 0–100                 |
| `gradedOn`                  | fecha o null  | dentro del periodo    |
| `notGraded`                 | boolean       | opcional              |
| `notGradedReason` / `notes` | string o null | 1–500 / 1–1000        |
| `observations`              | string        | 1–2000                |

`200` `{ trackingRecord, cutoffGrade, warnings[] }`; `400`, `401`, `403`, `404`, `409`, `429`.

```json
// Solicitud
{ "grade": 4.8, "correctionReason": "Rúbrica actualizada" }
// 200 (extracto)
{ "cutoffGrade": { "id": "cg-1", "grade": 4.8, "status": "SUBMITTED", "correctionReason": "Rúbrica actualizada" }, "warnings": [] }
```

<a id="get-cutoff-history"></a>

### `GET /api/v1/tracking-records/{id}/cutoff-grades/{cutoffId}/history`

**Headers:** `Authorization: Bearer <jwt>`. **Cookies:** ninguna requerida. Path `id`, `cutoffId`. `200`; `400`, `401`, `403`, `404`, `429`, `500`.

```json
{
  "cutoffId": "cg-1",
  "entries": [
    {
      "id": "log-2",
      "action": "UPDATE",
      "changedById": "usr-ficticio",
      "changedByName": "Operador Ficticio",
      "changedAt": "2027-03-01T15:00:00.000Z",
      "reason": "Rúbrica actualizada",
      "previousValue": {
        "grade": 4.5,
        "cumulativeGrade": null,
        "progressPct": null,
        "gradedOn": "2027-02-15",
        "notGraded": false,
        "notGradedReason": null,
        "notes": null,
        "status": "SUBMITTED",
        "correctionReason": null
      },
      "newValue": {
        "grade": 4.8,
        "cumulativeGrade": null,
        "progressPct": null,
        "gradedOn": "2027-02-15",
        "notGraded": false,
        "notGradedReason": null,
        "notes": null,
        "status": "SUBMITTED",
        "correctionReason": "Rúbrica actualizada"
      }
    }
  ]
}
```

## Reglas de negocio

- **BR-TRK-010** Una nota enviada solo cambia por corrección con motivo nuevo ([L97](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L97), [L106](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L106); [trigger](../../../app/prisma/tenant/migrations/20261215000100_grading_rules/migration.sql#L129)).
- **BR-TRK-031** Cada mutación de ficha, nota e inglés se audita en su transacción ([`prisma-audit-logger.ts`](../../../app/src/database/prisma-audit-logger.ts)).

## Componentes involucrados

`TrackingCutoffGradesService`, `TrackingRecordsService.getCutoffHistory`, `PrismaTrackingRecordDao.correctCutoffGrade`/`findCutoffHistory`, `PrismaAuditLogger`.

## Seguridad

Corrección: `IES_OPERATOR`. Historial: cualquiera de `tracking-record:create`, `tracking-record:review`, `reports:view`, incluido el estudiante, que ve motivos y nombres del personal (F-TRK-011). La corrección no requiere aprobación de un segundo usuario.

## Persistencia

Corrección: dos `UPDATE` de `cutoff_grades`, `tracking_records`, `audit_logs`, riesgo, en una transacción. Historial: `public.audit_logs` y `public."user"`, sin paginación.

## Diagramas

```mermaid
flowchart LR
  OP["Operador IES"] --> U1(["UC-066 Corregir nota"])
  V["Secretaría, IES o Estudiante"] --> U2(["UC-067 Ver historial"])
```

```mermaid
sequenceDiagram
  actor O as Operador
  participant S as CutoffService
  participant DB as PostgreSQL
  O->>S: "PATCH cutoff-grades"
  S->>DB: BEGIN y bloqueo de ficha
  S->>DB: nota a DRAFT con motivo
  S->>DB: nuevos valores y SUBMITTED
  S->>DB: ficha, auditoría y riesgo
  S->>DB: COMMIT
  S-->>O: 200
```

```mermaid
flowchart TD
  A["PATCH"] --> B{"Nota SUBMITTED"}
  B -- "no" --> E["404 o 409"]
  B -- "sí" --> C{"Motivo distinto"}
  C -- "no" --> E
  C -- "sí" --> D["Fusionar y validar"] --> F["Reabrir, guardar, reenviar"] --> G["200"]
```

El ciclo de vida de la nota está en [registro](cutoff-grades.md#diagramas).

## Pruebas

- **Existentes:** specs de [notas](../../../app/src/modules/academic-tracking/services/tracking-cutoff-grades.service.spec.ts) y [fichas](../../../app/src/modules/academic-tracking/services/tracking-records.service.spec.ts) (historial, 404), [`e2e`](../../../app/test/academic-tracking.e2e-spec.ts), [`integration`](../../../app/test/academic-tracking.integration-spec.ts) (trigger y `changedByName`).
- **No cubiertos:** motivo repetido por HTTP; corrección con el campo que no usa el modelo; corrección a `notGraded`; historial para estudiante.
- **Recomendados:** pruebas que fijen el comportamiento de F-TRK-002.

## Trazabilidad

| Comportamiento   | Archivo                           | Clase o función      | Evidencia                                                                                          |
| ---------------- | --------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------- |
| Corrección       | tracking-cutoff-grades.service.ts | `executeCorrection`  | [L192](../../../app/src/modules/academic-tracking/services/tracking-cutoff-grades.service.ts#L192) |
| Reapertura en BD | prisma-tracking-record.dao.ts     | `correctCutoffGrade` | [L321](../../../app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts#L321)          |
| Historial        | idem                              | `findCutoffHistory`  | [L498](../../../app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts#L498)          |
