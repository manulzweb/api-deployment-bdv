# Registro de notas por corte o componente

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Fuente: código. [Índice de API](../../api/academic-tracking.md).

## Identificación

- **Caso de uso:** [UC-065](../../use-cases/academic-tracking/UC-065-register-cutoff-grade.md)
- **Dominio:** academic-tracking · **Estado:** Implementado

## Objetivo

Guardar una nota como borrador (`DRAFT`) o enviarla (`SUBMITTED`) y recalcular la ficha.

## Actores

Operador IES.

## Precondiciones

Ficha en `OPEN` o `CORRECTION_PENDING`; periodo escribible; el componente pertenece a la versión; la nota no está `SUBMITTED`.

## Disparador

`POST /api/v1/tracking-records/{id}/cutoff-grades`.

## Ruta feliz

1. Petición con `componentId`, valor y `submit`.
2. Pipeline común: middleware CSRF en escrituras ([`csrf.ts`](../../../app/src/config/csrf.ts)), JWT EdDSA + sesión y usuario `ACTIVE` leídos de BD ([`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)), límite de 100 peticiones/s por cuenta o IP ([`throttle.ts`](../../../app/src/config/throttle.ts)), `@RequirePermission` (deny-by-default) y validación Zod ([`app.setup.ts`](../../../app/src/app.setup.ts)). Permiso `tracking-record:create`.
3. Lee la ficha y aplica alcance; comprueba periodo escribible; carga versión y periodo ([`upsertCutoffGrade`](../../../app/src/modules/academic-tracking/services/tracking-cutoff-grades.service.ts#L71)).
4. Abre transacción en el esquema IES y bloquea la ficha (`SELECT ... FOR UPDATE`); exige estado editable.
5. Valida componente, no enviado, fecha, orden, escala, decimales y avance ([`validateCutoffInput`](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L132)).
6. Si `submit`, calcula una vista previa y exige observaciones si queda en riesgo o reprobado.
7. Upsert de la nota; [recalcula](grade-calculation.md); actualiza la ficha; audita; evalúa riesgo (misma transacción).
8. Publica `tracking-record.updated` (sin suscriptores, F-TRK-008).
9. Responde `200` con `trackingRecord`, `cutoffGrade`, `warnings`.

## Flujos alternativos

- **Borrador:** no participa en el cálculo, no exige valor ni observaciones y no genera advertencias; aun así actualiza la ficha, audita y evalúa riesgo. Las `observations` enviadas se guardan.
- **Sin calificar:** `notGraded=true` con `notGradedReason`.
- **Sobrescritura de borrador:** reemplaza la nota completa; los campos omitidos quedan en `null`.

## Flujos de excepción

| HTTP | Mensaje                                                                                                                                                                                                                                     | Condición                                                         | Origen (tracking-validation.rules.ts salvo indicación)                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 400  | `Component "..." does not belong to grading model version "...".`                                                                                                                                                                           | componente ajeno                                                  | [L89](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L89)                             |
| 400  | `gradedOn (...) must fall within the academic period (...)`                                                                                                                                                                                 | fecha fuera del periodo                                           | [L488](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L488)                           |
| 400  | `A cutoff marked as notGraded cannot include a grade value.` / `notGradedReason is required when notGraded is true.`                                                                                                                        | sin calificar mal formado                                         | [L157](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L157)                           |
| 400  | `A grade value is required to submit a graded cutoff.`                                                                                                                                                                                      | envío sin nota                                                    | [L190](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L190)                           |
| 400  | `Grade X is outside the model scale (...)` / `Grade X exceeds the model precision of N decimal place(s).`                                                                                                                                   | escala o decimales                                                | [L217](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L217)                           |
| 400  | `progressPct is only accepted for cumulative or progress grading models.` / `progressPct is required for PROGRESS grading models.` / `progressPct must be greater than 0 and at most 100.` / `Projected grade (...) exceeds scaleMax (...)` | avance                                                            | [L532](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L532)                           |
| 400  | `Observations are mandatory when the academic status is AT_RISK or FAILED.`                                                                                                                                                                 | envío en riesgo sin observaciones                                 | [L245](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L245)                           |
| 404  | `Tracking record "{id}" does not exist.` / `Not Found`                                                                                                                                                                                      | Ficha inexistente / ficha fuera del alcance                       | [`tracking-context.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L78) |
| 409  | `Grades cannot be modified because the academic period is closed or past the deadline for this IES.`                                                                                                                                        | periodo no escribible                                             | [L63](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L63)                             |
| 409  | `The tracking record is {status} and cannot be edited.`                                                                                                                                                                                     | ficha en revisión o cerrada                                       | [L77](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L77)                             |
| 409  | `A submitted cutoff grade is locked; use the correction endpoint with a mandatory reason.`                                                                                                                                                  | ya enviada                                                        | [L99](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L99)                             |
| 409  | `Cutoff "..." (position N) must be registered before position M.` / `Required cutoff "..." must be submitted before ...`                                                                                                                    | corte saltado                                                     | [L516](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L516)                           |
| 409  | `progressPct (...) must be strictly greater/less than cutoff N (...)`                                                                                                                                                                       | avance no creciente                                               | [L594](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L594)                           |
| 409  | mensaje del trigger                                                                                                                                                                                                                         | regla de BD                                                       | [`database-rule-conflict.ts`](../../../app/src/database/database-rule-conflict.ts)                                   |
| 401  | Guard de autenticación                                                                                                                                                                                                                      | Sin Bearer válido, sesión inexistente/expirada o usuario inactivo | [`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)              |
| 403  | Permiso insuficiente                                                                                                                                                                                                                        | El rol no tiene ninguno de los permisos de la ruta                | [`access.policy.ts`](../../../app/src/common/guards/access.policy.ts)                                                |
| 429  | Throttler                                                                                                                                                                                                                                   | Más de 100 peticiones por segundo                                 | [`throttle.ts`](../../../app/src/config/throttle.ts)                                                                 |
| 403  | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`)                                                                                                                                                                                | Escritura sin token CSRF válido                                   | [`csrf.ts`](../../../app/src/config/csrf.ts#L45)                                                                     |

## Postcondiciones

Nota persistida; `estimatedGrade`, `finalGrade`, `normalizedGrade`, `academicStatus` actualizados; auditoría `CREATE`/`UPDATE` de `cutoff_grades`; riesgo evaluado.

## Contrato de API

<a id="post-cutoff-grades"></a>

### `POST /api/v1/tracking-records/{id}/cutoff-grades`

**Headers:** `Authorization: Bearer <jwt>`, `X-CSRF-Token: <token>` (de `GET /api/v1/csrf-token`), `Content-Type: application/json`. **Cookies:** `csrf_client` y `csrf_token` (prefijo `__Host-` en producción). Path `id` (string 1–100). Sin query.

| Campo                      | Tipo                | Restricciones ([schema](../../../app/src/modules/academic-tracking/schemas/upsert-cutoff-grade.schema.ts)) |
| -------------------------- | ------------------- | ---------------------------------------------------------------------------------------------------------- |
| `componentId`              | string              | requerido, 1–100                                                                                           |
| `grade`, `cumulativeGrade` | number o null       | 0–999.99, máx. 2 decimales                                                                                 |
| `progressPct`              | number o null       | 0–100, máx. 2 decimales (el servicio exige >0)                                                             |
| `gradedOn`                 | `YYYY-MM-DD` o null | dentro del periodo (hora de Colombia)                                                                      |
| `notGraded`                | boolean             | defecto `false`                                                                                            |
| `notGradedReason`          | string o null       | 1–500                                                                                                      |
| `notes`                    | string o null       | 1–1000                                                                                                     |
| `observations`             | string              | 1–2000 (de la ficha)                                                                                       |
| `submit`                   | boolean             | defecto `false`                                                                                            |

Objeto estricto: campos calculados (p. ej. `estimatedGrade`) → 400.

**Respuestas:** `200` `{ trackingRecord, cutoffGrade, warnings[] }`; `400`, `401`, `403`, `404`, `409`, `429`. Ver [modelo](record-query.md#modelo-de-respuesta).

```json
// Solicitud
{ "componentId": "cmp-2", "grade": 1.8, "gradedOn": "2027-04-01", "observations": "Tutoría asignada", "submit": true }
// 200 (extracto)
{ "cutoffGrade": { "id": "cg-2", "grade": 1.8, "status": "SUBMITTED" },
  "warnings": [{ "code": "SHARP_GRADE_DROP", "message": "Grade dropped by 2.7 points compared to the previous cutoff (4.5 -> 1.8).", "componentId": "cmp-2", "previousGrade": 4.5, "currentGrade": 1.8, "drop": 2.7 }],
  "trackingRecord": { "id": "tr-ficticio-1", "academicStatus": "IN_PROGRESS" } }
```

## Reglas de negocio

- **BR-TRK-008** Solo `OPEN` y `CORRECTION_PENDING` admiten edición ([L70](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L70)).
- **BR-TRK-009** El componente debe ser de la versión de la ficha ([L83](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L83)).
- **BR-TRK-011** En modelos `CUTOFFS`, todo corte anterior debe tener registro; para enviar, los obligatorios anteriores deben estar enviados ([L494](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L494)).
- **BR-TRK-012** Nota dentro de escala y precisión; enviar exige valor ([L189](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L189)).
- **BR-TRK-013** Sin calificar: sin nota y con motivo ([L150](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L150)).
- **BR-TRK-014** `gradedOn` dentro del periodo, UTC-5 ([L480](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L480)).
- **BR-TRK-015** `progressPct` solo en acumulado/avance; obligatorio al enviar en `PROGRESS`; estrictamente creciente; proyección ≤ `scaleMax` ([L532](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L532)).
- **BR-TRK-016** Observaciones obligatorias con `AT_RISK`/`FAILED` al enviar, corregir y cerrar ([L234](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L234)).
- **BR-TRK-032** Escrituras sobre una misma ficha serializadas con bloqueo de fila ([DAO L138](../../../app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts#L138)).

## Componentes involucrados

`TrackingCutoffGradesService`, `TrackingContextService`, `PureGradeCalculator`, reglas de validación, `PrismaTrackingRecordDao`, `AuditLogger`, `RiskEvaluator` (`RiskEngine`), `EventPublisher`.

## Seguridad

Solo `IES_OPERATOR`, limitado a su IES (404 fuera). Esquema estricto; CSRF; auditoría en la transacción. No se comprueba el estado actual del beneficiario (F-TRK-012). Las ventanas por corte del periodo no se aplican (F-TRK-016).

## Persistencia

Escribe `cutoff_grades`, `tracking_records`, `public.audit_logs` y tablas de riesgo en una transacción. Restricciones: único `(tracking_record_id, component_id)`, CHECKs y trigger [`bdv_cutoff_grade_valid`](../../../app/prisma/tenant/migrations/20261215000100_grading_rules/migration.sql#L129). Concurrencia: `FOR UPDATE`. La comprobación del plazo ocurre antes de la transacción.

## Diagramas

```mermaid
flowchart LR
  OP["Operador IES"] --> U(["UC-065 Registrar nota"])
  U -. "incluye" .-> C(["UC-069 Calcular estado"])
```

```mermaid
sequenceDiagram
  actor O as Operador
  participant S as CutoffService
  participant DB as PostgreSQL
  participant R as RiskEngine
  O->>S: "POST cutoff-grades"
  S->>DB: leer ficha, periodo y modelo
  S->>DB: BEGIN y bloqueo FOR UPDATE
  S->>S: validar y calcular
  S->>DB: upsert nota, ficha y auditoría
  S->>R: evaluateAcademicRisk en la misma transacción
  S->>DB: COMMIT
  S-->>O: 200 con advertencias
```

```mermaid
flowchart TD
  A["Solicitud"] --> B{"Periodo y ficha editables"}
  B -- "no" --> E["409"]
  B -- "sí" --> C{"Validaciones"}
  C -- "fallan" --> F["400 o 409"]
  C -- "pasan" --> D{"submit"}
  D -- "sí" --> G{"Riesgo sin observaciones"}
  G -- "sí" --> F
  G -- "no" --> H["Guardar y recalcular"]
  D -- "no" --> H
  H --> I["200"]
```

```mermaid
stateDiagram-v2
  [*] --> DRAFT: submit false
  [*] --> SUBMITTED: submit true
  DRAFT --> DRAFT: guardar borrador
  DRAFT --> SUBMITTED: enviar
  SUBMITTED --> SUBMITTED: corregir con motivo
```

## Pruebas

- **Existentes:** [`cutoff service spec`](../../../app/src/modules/academic-tracking/services/tracking-cutoff-grades.service.spec.ts) (escala, fecha, salto, borrador, bloqueo, observaciones, caída); [`validation spec`](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.spec.ts); [`e2e`](../../../app/test/academic-tracking.e2e-spec.ts) (campos calculados 400, 409 sobre enviada); [`integration`](../../../app/test/academic-tracking.integration-spec.ts) (M3, borrador sin riesgo, concurrencia).
- **No cubiertos:** `notGraded` por HTTP; componente ajeno; avance en borrador; IES cerrada o plazo vencido por endpoint; CSRF.
- **Recomendados:** escritura al borde del plazo efectivo.

## Trazabilidad

| Comportamiento        | Archivo                           | Clase o función        | Evidencia                                                                                          |
| --------------------- | --------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------- |
| Orquestación          | tracking-cutoff-grades.service.ts | `executeUpsert`        | [L130](../../../app/src/modules/academic-tracking/services/tracking-cutoff-grades.service.ts#L130) |
| Recálculo y auditoría | idem                              | `finalizeCutoffChange` | [L292](../../../app/src/modules/academic-tracking/services/tracking-cutoff-grades.service.ts#L292) |
| Upsert                | prisma-tracking-record.dao.ts     | `upsertCutoffGrade`    | [L275](../../../app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts#L275)          |
