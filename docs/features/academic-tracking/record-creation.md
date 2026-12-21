# Apertura de fichas de seguimiento

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Fuente: código. [Índice de API](../../api/academic-tracking.md).

## Identificación

- **Casos de uso:** [UC-060](../../use-cases/academic-tracking/UC-060-open-tracking-record.md), [UC-061](../../use-cases/academic-tracking/UC-061-generate-records-on-period-opened.md), [UC-062](../../use-cases/academic-tracking/UC-062-align-record-on-promotion.md)
- **Dominio:** academic-tracking · **Estado:** Implementado (DAO Prisma en [`academic-tracking.module.ts`](../../../app/src/modules/academic-tracking/academic-tracking.module.ts#L34))

## Objetivo

Crear la ficha (`tracking_records`) de un beneficiario en un periodo, con la versión de modelo de calificación vigente.

## Actores

Operador IES (manual); sistema (apertura de periodo, ejecución de promociones).

## Precondiciones

Beneficiario registrado y `ACTIVE`; periodo `OPEN`, no cerrado para la IES y dentro de la fecha límite efectiva; versión `PUBLISHED` asignada a la IES (o a su programa); esquema de la IES migrado y vistas `public.v_*` construidas.

## Disparador

`POST /api/v1/tracking-records`; evento en proceso `academic-period.opened`; llamada interna `createForPromotion` desde promociones.

## Ruta feliz (manual)

1. Petición `{ beneficiaryId, periodId }`.
2. Pipeline común: middleware CSRF en escrituras ([`csrf.ts`](../../../app/src/config/csrf.ts)), JWT EdDSA + sesión y usuario `ACTIVE` leídos de BD ([`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)), límite de 100 peticiones/s por cuenta o IP ([`throttle.ts`](../../../app/src/config/throttle.ts)), `@RequirePermission` (deny-by-default) y validación Zod ([`app.setup.ts`](../../../app/src/app.setup.ts)). Permiso `tracking-record:create`.
3. Zod estricto ([`create-tracking-record.schema.ts`](../../../app/src/modules/academic-tracking/schemas/create-tracking-record.schema.ts)).
4. Localiza el beneficiario (`public.beneficiary_index` y esquema de la IES) y aplica el alcance.
5. Exige `ACTIVE`, periodo existente y escribible ([`create`](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L38)).
6. Resuelve la versión vigente.
7. Transacción en el esquema de la IES: inserta la ficha (`OPEN`) y la auditoría `CREATE`.
8. Carga modelo y versión y responde `201` con cabecera `Location`.

## Flujos alternativos

- **Lote al abrir periodo** ([`tracking-events.listener.ts`](../../../app/src/modules/academic-tracking/listeners/tracking-events.listener.ts#L47)): no bloquea la apertura; recorre las IES con esquema en lotes de 5; omite IES no escribibles o sin asignaciones y beneficiarios sin versión aplicable; inserta con `skipDuplicates` y audita cada fila con el usuario que abrió el periodo. El fallo de una IES se registra en el log y no detiene las demás ni se reintenta.
- **Promoción** ([`createForPromotion`](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L79)): si la ficha ya existe y está `OPEN` con otro semestre, actualiza el semestre y audita `UPDATE`; si no existe, la crea en la transacción de la promoción. Con `requireAssignedModel=false` y sin modelo asignado devuelve `null`.

## Flujos de excepción

| HTTP | Mensaje                                                                                              | Condición                                                                      | Origen                                                                                                                |
| ---- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| 400  | lista de errores Zod                                                                                 | campos ausentes, extra, vacíos, >100 caracteres o con espacios en los extremos | [`text.schema.ts`](../../../app/src/common/schemas/text.schema.ts)                                                    |
| 404  | `Beneficiary "{id}" does not exist.` / `Not Found`                                                   | inexistente / fuera del alcance                                                | [`tracking-context.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L63)  |
| 404  | periodo no encontrado                                                                                | `periodId` desconocido                                                         | [`tracking-context.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L148) |
| 409  | `Beneficiary "{id}" is {status}: only ACTIVE beneficiaries can open tracking records.`               | estado distinto de `ACTIVE`                                                    | [`tracking-records.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L46)  |
| 409  | `Grades cannot be modified because the academic period is closed or past the deadline for this IES.` | periodo no `OPEN`, cerrado para la IES o vencido                               | [`tracking-validation.rules.ts`](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L61)   |
| 409  | `No published grading model is assigned to IES ... for period ...`                                   | sin asignación vigente                                                         | [`tracking-context.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L115) |
| 409  | `Tracking record already exists for beneficiary ... in period ...`                                   | índice único                                                                   | [`tracking-records.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L258) |
| 409  | mensaje del trigger                                                                                  | regla de BD (`P0001`/`23514`)                                                  | [`database-rule-conflict.ts`](../../../app/src/database/database-rule-conflict.ts)                                    |
| 401  | Guard de autenticación                                                                               | Sin Bearer válido, sesión inexistente/expirada o usuario inactivo              | [`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)               |
| 403  | Permiso insuficiente                                                                                 | El rol no tiene ninguno de los permisos de la ruta                             | [`access.policy.ts`](../../../app/src/common/guards/access.policy.ts)                                                 |
| 429  | Throttler                                                                                            | Más de 100 peticiones por segundo                                              | [`throttle.ts`](../../../app/src/config/throttle.ts)                                                                  |
| 403  | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`)                                         | Escritura sin token CSRF válido                                                | [`csrf.ts`](../../../app/src/config/csrf.ts#L45)                                                                      |

## Postcondiciones

Existe una ficha `OPEN` sin notas; `academicStatus` es `NULL` (la API muestra `IN_PROGRESS`); queda auditoría. La aplicación no evalúa el riesgo al abrir; el trigger `trg_risk_sheet` actúa tras el `INSERT` ([`migración de fuentes de riesgo`](../../../app/prisma/tenant/migrations/20261220120000_risk_sources/migration.sql#L50)).

## Contrato de API

<a id="post-tracking-records"></a>

### `POST /api/v1/tracking-records`

**Headers:** `Authorization: Bearer <jwt>`, `X-CSRF-Token: <token>` (de `GET /api/v1/csrf-token`), `Content-Type: application/json`. **Cookies:** `csrf_client` y `csrf_token` (prefijo `__Host-` en producción). Sin path ni query params.

| Campo           | Tipo   | Restricciones                             |
| --------------- | ------ | ----------------------------------------- |
| `beneficiaryId` | string | requerido, 1–100, sin espacios exteriores |
| `periodId`      | string | requerido, 1–100, sin espacios exteriores |

**Respuestas:** `201` [ficha detallada](record-query.md#modelo-de-respuesta) + `Location: /api/v1/tracking-records/{id}`; `400`, `401`, `403`, `404`, `409`, `429`.

```json
// Solicitud
{ "beneficiaryId": "ben-ficticio-1", "periodId": "per-ficticio-1" }
// 201 (extracto)
{ "id": "tr-ficticio-1", "status": "OPEN", "academicStatus": "IN_PROGRESS", "semester": 2, "cutoffGrades": [], "englishRecord": null }
```

## Reglas de negocio

- **BR-TRK-001** Una ficha por beneficiario y periodo ([`schema.prisma`](../../../app/prisma/tenant/schema.prisma#L283)).
- **BR-TRK-002** La apertura manual exige beneficiario `ACTIVE` ([`tracking-records.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L46)).
- **BR-TRK-003** Escribir exige periodo `OPEN`, IES no cerrada y fecha no posterior al plazo efectivo ([`period-ies.service.ts`](../../../app/src/modules/academic-periods/services/period-ies.service.ts#L193)).
- **BR-TRK-004** Versión vigente: asignación `PUBLISHED` con `desde <= inicio del periodo < hasta`; gana la de programa sobre la general de la IES ([`prisma-effective-grading-model.dao.ts`](../../../app/src/modules/academic-tracking/dao/prisma-effective-grading-model.dao.ts#L72), [`pickEffectiveVersionId`](../../../app/src/modules/academic-tracking/dao/effective-grading-model.dao.ts#L9)).
- **BR-TRK-005** La ficha fija `versionId`, `programId` y `semester` al crearse.
- **BR-TRK-006** Al abrir un periodo se generan fichas para los beneficiarios `ACTIVE` con modelo aplicable ([`listener`](../../../app/src/modules/academic-tracking/listeners/tracking-events.listener.ts#L107)).
- **BR-TRK-007** La promoción es idempotente; solo una ficha `OPEN` cambia de semestre ([`alignSemester`](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L184)).

## Componentes involucrados

`AcademicTrackingController`, `TrackingRecordsService`, `TrackingContextService`, `TrackingEventsListener`, `PrismaTrackingRecordDao`, `PrismaEffectiveGradingModelDao`, `PeriodIesService`, `GradingModelsService`, `ScopeService`, `AuditLogger`.

## Seguridad

- **Authn/Authz:** Bearer + sesión; `tracking-record:create` (solo `IES_OPERATOR`).
- **Alcance:** la IES del beneficiario debe ser la del operador; 404 fuera de alcance (los mensajes difieren del de inexistente, F-TRK-001).
- **Validación/abuso:** esquema estricto; duplicados bloqueados por índice; límite global.
- **Auditoría:** explícita en la misma transacción (`public.audit_logs`).
- **Riesgos:** el lote corre en memoria, sin persistencia ni reintento (F-TRK-006), y en una sola transacción por IES (F-TRK-007).

## Persistencia

Lee `public.beneficiary_index`, `public.ies`, `public.academic_periods`, `public.ies_grading_models`, `period_ies_configs`, `beneficiaries` (esquema IES). Escribe `tracking_records` (esquema IES) y `public.audit_logs` en una transacción. Restricciones: único `(beneficiary_id, period_id)`, trigger [`bdv_tracking_record_valid`](../../../app/prisma/tenant/migrations/20261215000100_grading_rules/migration.sql#L55). Concurrencia: la colisión `P2002` se traduce a 409; el lote ignora duplicados.

## Diagramas

```mermaid
flowchart LR
  OP["Operador IES"] --> U1(["UC-060 Abrir ficha"])
  SYS["Sistema"] --> U2(["UC-061 Generar fichas del periodo"])
  PRO["Módulo de promociones"] --> U3(["UC-062 Alinear ficha por promoción"])
```

```mermaid
sequenceDiagram
  actor O as Operador
  participant C as Controller
  participant S as RecordsService
  participant X as ContextService
  participant DB as PostgreSQL
  O->>C: "POST /api/v1/tracking-records"
  C->>S: create(dto, user)
  S->>X: beneficiario, alcance, periodo y versión
  X->>DB: lecturas
  S->>DB: INSERT ficha y auditoría (transacción)
  S->>X: enrichDetail
  C-->>O: 201 y Location
```

```mermaid
flowchart TD
  A["Solicitud válida"] --> B{"Beneficiario en alcance"}
  B -- "no" --> E4["404"]
  B -- "sí" --> C{"ACTIVE y periodo escribible"}
  C -- "no" --> E9["409"]
  C -- "sí" --> D{"Modelo vigente"}
  D -- "no" --> E9
  D -- "sí" --> F{"Ya existe"}
  F -- "sí" --> E9
  F -- "no" --> G["Insertar, auditar, 201"]
```

El ciclo de vida de la ficha está en [cierre](closure-workflow.md#diagramas).

## Pruebas

- **Existentes:** [`tracking-records.service.spec.ts`](../../../app/src/modules/academic-tracking/services/tracking-records.service.spec.ts) (creación, no `ACTIVE`, periodo cerrado, alineación de semestre); [`tracking-events.listener.spec.ts`](../../../app/src/modules/academic-tracking/listeners/tracking-events.listener.spec.ts) (lote, IES cerrada, idempotencia, no bloqueo); [`academic-tracking.e2e-spec.ts`](../../../app/test/academic-tracking.e2e-spec.ts) (201, `Location`, duplicado 409, periodo no abierto); [`integration`](../../../app/test/academic-tracking.integration-spec.ts) (lote en Postgres).
- **No cubiertos:** ausencia de modelo por HTTP; `requireAssignedModel=false`; fallo de una IES en el lote; duplicado concurrente en Postgres; lote grande.
- **Recomendados:** prueba de carga del lote y de carrera de dos `POST`.

## Trazabilidad

| Comportamiento  | Archivo                               | Clase o función                  | Evidencia                                                                                       |
| --------------- | ------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------- |
| Apertura manual | tracking-records.service.ts           | `create`                         | [L38](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L38)      |
| Lote            | tracking-events.listener.ts           | `generateForIes`                 | [L107](../../../app/src/modules/academic-tracking/listeners/tracking-events.listener.ts#L107)   |
| Promoción       | tracking-records.service.ts           | `createForPromotion`             | [L79](../../../app/src/modules/academic-tracking/services/tracking-records.service.ts#L79)      |
| Versión vigente | prisma-effective-grading-model.dao.ts | `findEffectiveAssignmentsForIes` | [L37](../../../app/src/modules/academic-tracking/dao/prisma-effective-grading-model.dao.ts#L37) |
