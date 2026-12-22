# Métricas de la ficha e inglés extracurricular

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Fuente: código. [Índice de API](../../api/academic-tracking.md).

## Identificación

- **Caso de uso:** [UC-068](../../use-cases/academic-tracking/UC-068-update-metrics-and-english.md)
- **Dominio:** academic-tracking · **Estado:** Implementado

## Objetivo

Registrar asistencia, asignaturas perdidas, méritos, observaciones, recomendaciones e inglés.

## Actores

Operador IES.

## Precondiciones

Ficha editable y periodo escribible; cada métrica habilitada en la versión del modelo.

## Disparador

`PATCH /api/v1/tracking-records/{id}/metrics`.

## Ruta feliz

1. Petición con al menos un campo.
2. Pipeline común: middleware CSRF en escrituras ([`csrf.ts`](../../../app/src/config/csrf.ts)), JWT EdDSA + sesión y usuario `ACTIVE` leídos de BD ([`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)), límite de 100 peticiones/s por cuenta o IP ([`throttle.ts`](../../../app/src/config/throttle.ts)), `@RequirePermission` (deny-by-default) y validación Zod ([`app.setup.ts`](../../../app/src/app.setup.ts)). Permiso `tracking-record:create`.
3. Alcance, periodo escribible y versión; valida métricas habilitadas e inglés; calcula `passed` ([`updateMetrics`](../../../app/src/modules/academic-tracking/services/tracking-metrics.service.ts#L36)).
4. Transacción: bloquea la ficha, recalcula el estado académico, actualiza ficha y upsert de inglés.
5. Audita ficha y, si hubo inglés, `english_records`; evalúa riesgo.
6. Publica `tracking-record.updated`; responde `200` con advertencia `LOW_ATTENDANCE` si procede.

## Flujos alternativos

- `null` borra una métrica y recalcula (puede quitar `AT_RISK`); omitirla la conserva.
- `englishRecord.applies=false` deja `grade`, `passed`, `languageLevel` en `null`.
- Solo se persiste `academicStatus` del recálculo, no las notas calculadas.

## Flujos de excepción

| HTTP | Mensaje                                                                                                                           | Condición                                                         | Origen                                                                                                                      |
| ---- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 400  | `At least one field must be provided.` u otros errores Zod                                                                        | cuerpo vacío, campos extra (p. ej. `passed`)                      | [`update-tracking-metrics.schema.ts`](../../../app/src/modules/academic-tracking/schemas/update-tracking-metrics.schema.ts) |
| 400  | `Attendance is not tracked by this grading model version.` / `Failed subjects are not tracked ...` / `Merits are not tracked ...` | métrica deshabilitada (incluso con `null`)                        | [L302](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L302)                                  |
| 400  | `English module can only be recorded when the grading model configures English as EXTRACURRICULAR.`                               | modo distinto                                                     | [L333](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L333)                                  |
| 404  | `Tracking record "{id}" does not exist.` / `Not Found`                                                                            | Ficha inexistente / ficha fuera del alcance                       | [`tracking-context.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L78)        |
| 409  | periodo no escribible / `The tracking record is {status} and cannot be edited.`                                                   | ver [registro](cutoff-grades.md#flujos-de-excepción)              | [L61](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L61)                                    |
| 401  | Guard de autenticación                                                                                                            | Sin Bearer válido, sesión inexistente/expirada o usuario inactivo | [`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)                     |
| 403  | Permiso insuficiente                                                                                                              | El rol no tiene ninguno de los permisos de la ruta                | [`access.policy.ts`](../../../app/src/common/guards/access.policy.ts)                                                       |
| 429  | Throttler                                                                                                                         | Más de 100 peticiones por segundo                                 | [`throttle.ts`](../../../app/src/config/throttle.ts)                                                                        |
| 403  | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`)                                                                      | Escritura sin token CSRF válido                                   | [`csrf.ts`](../../../app/src/config/csrf.ts#L45)                                                                            |

## Postcondiciones

Métricas guardadas, estado recalculado, auditoría y riesgo evaluado.

## Contrato de API

<a id="patch-metrics"></a>

### `PATCH /api/v1/tracking-records/{id}/metrics`

**Headers:** `Authorization: Bearer <jwt>`, `X-CSRF-Token: <token>` (de `GET /api/v1/csrf-token`), `Content-Type: application/json`. **Cookies:** `csrf_client` y `csrf_token` (prefijo `__Host-` en producción). Path `id` (string 1–100).

| Campo                             | Tipo          | Restricciones                   |
| --------------------------------- | ------------- | ------------------------------- |
| `attendancePct`                   | number o null | 0–100, 2 decimales              |
| `failedSubjects`                  | int o null    | 0–99                            |
| `merits`                          | string o null | 1–1000                          |
| `observations`, `recommendations` | string o null | 1–2000                          |
| `englishRecord.applies`           | boolean       | requerido si se envía el objeto |
| `englishRecord.grade`             | number o null | 0–999.99 (escala propia)        |
| `englishRecord.languageLevel`     | string o null | 1–10                            |

`200` `{ trackingRecord, warnings[] }` (sin `cutoffGrade`); `400`, `401`, `403`, `404`, `409`, `429`.

```json
// Solicitud
{ "attendancePct": 75, "englishRecord": { "applies": true, "grade": 4.2, "languageLevel": "B1" } }
// 200 (extracto)
{ "warnings": [{ "code": "LOW_ATTENDANCE", "message": "Attendance (75%) is below the minimum required (80%)." }],
  "trackingRecord": { "attendancePct": 75, "academicStatus": "AT_RISK", "englishRecord": { "applies": true, "grade": 4.2, "passed": true } } }
```

## Reglas de negocio

- **BR-TRK-023** Advertencia si la asistencia es menor que el mínimo del modelo ([L429](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L429)).
- **BR-TRK-024** Asistencia, perdidas y méritos solo si el modelo los sigue ([L302](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L302)).
- **BR-TRK-025** Inglés solo en `EXTRACURRICULAR`; `passed = grade >= englishPassingGrade`, o `null` sin alguno de los dos ([`resolveEnglishPayload`](../../../app/src/modules/academic-tracking/services/tracking-metrics.service.ts#L169)).

## Componentes involucrados

`TrackingMetricsService`, `TrackingContextService`, `PureGradeCalculator`, `PrismaTrackingRecordDao.updateMetrics`, `AuditLogger`, `RiskEvaluator`.

## Seguridad

Solo `IES_OPERATOR` de la IES. Esquema estricto. La auditoría conserva la ficha completa anterior y nueva, con textos libres. No se exigen observaciones aquí aunque el estado pase a riesgo (F-TRK-013).

## Persistencia

`tracking_records`, `english_records` (único por ficha), `audit_logs`, riesgo; una transacción con `FOR UPDATE`. CHECKs de asistencia, perdidas y nota de inglés; trigger [`bdv_tracking_detail_valid`](../../../app/prisma/tenant/migrations/20261215000100_grading_rules/migration.sql#L219).

## Diagramas

```mermaid
flowchart LR
  OP["Operador IES"] --> U(["UC-068 Actualizar métricas e inglés"])
  U -. "incluye" .-> C(["UC-069 Calcular estado"])
```

```mermaid
sequenceDiagram
  actor O as Operador
  participant S as MetricsService
  participant DB as PostgreSQL
  O->>S: "PATCH metrics"
  S->>S: validar contra el modelo
  S->>DB: BEGIN y bloqueo
  S->>DB: ficha, inglés, auditoría y riesgo
  S->>DB: COMMIT
  S-->>O: 200 con advertencias
```

```mermaid
flowchart TD
  A["PATCH"] --> B{"Métricas habilitadas"}
  B -- "no" --> E["400"]
  B -- "sí" --> C{"Ficha editable y periodo escribible"}
  C -- "no" --> F["409"]
  C -- "sí" --> D["Recalcular, guardar, auditar"] --> G["200"]
```

## Pruebas

- **Existentes:** [`metrics spec`](../../../app/src/modules/academic-tracking/services/tracking-metrics.service.spec.ts) (inglés, asistencia, limpiar, deshabilitadas); [`validation spec`](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.spec.ts); [`e2e`](../../../app/test/academic-tracking.e2e-spec.ts) (`passed` 400, `applies=false`).
- **No cubiertos:** cuerpo vacío; `englishPassingGrade` nulo; auditoría de inglés.
- **Recomendados:** riesgo sin observaciones tras `PATCH`.

## Trazabilidad

| Comportamiento | Archivo                       | Clase o función | Evidencia                                                                                  |
| -------------- | ----------------------------- | --------------- | ------------------------------------------------------------------------------------------ |
| Actualización  | tracking-metrics.service.ts   | `updateMetrics` | [L36](../../../app/src/modules/academic-tracking/services/tracking-metrics.service.ts#L36) |
| Persistencia   | prisma-tracking-record.dao.ts | `updateMetrics` | [L382](../../../app/src/modules/academic-tracking/dao/prisma-tracking-record.dao.ts#L382)  |
