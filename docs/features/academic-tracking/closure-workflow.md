# Solicitud de cierre, cierre y devolución

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Fuente: código. [Índice de API](../../api/academic-tracking.md).

## Identificación

- **Casos de uso:** [UC-070](../../use-cases/academic-tracking/UC-070-request-record-closure.md), [UC-071](../../use-cases/academic-tracking/UC-071-approve-and-close-record.md), [UC-072](../../use-cases/academic-tracking/UC-072-return-record-for-correction.md)
- **Dominio:** academic-tracking · **Estado:** Implementado

## Objetivo

Someter la ficha a revisión de la Secretaría, cerrarla o devolverla.

## Actores

Operador IES (solicita); Administrador (cierra, devuelve).

## Precondiciones

Ver la máquina de estados. Solicitar y cerrar exigen completitud.

## Disparador

`POST .../request-closure`, `.../close`, `.../return-for-correction`.

## Ruta feliz

1. Pipeline común: middleware CSRF en escrituras ([`csrf.ts`](../../../app/src/config/csrf.ts)), JWT EdDSA + sesión y usuario `ACTIVE` leídos de BD ([`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)), límite de 100 peticiones/s por cuenta o IP ([`throttle.ts`](../../../app/src/config/throttle.ts)), `@RequirePermission` (deny-by-default) y validación Zod ([`app.setup.ts`](../../../app/src/app.setup.ts)).
2. Lee ficha y alcance. Solicitud: periodo escribible. Cierre y devolución: periodo no `CLOSED` globalmente.
3. Transacción con bloqueo; valida la transición.
4. Solicitud y cierre: todos los componentes enviados (también los opcionales), nota final y normalizada, inglés extracurricular resuelto y observaciones si `AT_RISK`/`FAILED`.
5. Actualiza estado (`closedAt` al cerrar; `null` y `returnComment` al devolver), audita `STATUS_CHANGE`, evalúa riesgo.
6. Publica `tracking-record.status-changed` (sin suscriptores; no hay notificación por esta vía) y responde `200`.

## Flujos alternativos

- Desde `CORRECTION_PENDING` se vuelve a solicitar.
- Se puede devolver desde `CLOSURE_REQUESTED` o `CLOSED`.
- `returnComment` no se borra al volver a solicitar o cerrar.
- Vencido el plazo, el administrador puede devolver pero el operador no puede editar ni volver a solicitar sin prórroga (F-TRK-004).
- Con el periodo cerrado para la IES, cerrar o devolver pasa la comprobación de la aplicación y lo rechaza el trigger con 409 (F-TRK-003).

## Flujos de excepción

| HTTP | Mensaje                                                                                                                             | Condición                                                         | Origen                                                                                                                    |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 400  | errores Zod                                                                                                                         | `reason` ausente o >500; campos extra                             | [`return-tracking-record.schema.ts`](../../../app/src/modules/academic-tracking/schemas/return-tracking-record.schema.ts) |
| 400  | `Observations are mandatory when the academic status is AT_RISK or FAILED.`                                                         | solicitar/cerrar                                                  | [L245](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L245)                                |
| 404  | `Tracking record "{id}" does not exist.` / `Not Found`                                                                              | Ficha inexistente / ficha fuera del alcance                       | [`tracking-context.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L78)      |
| 409  | `Tracking record cannot transition from X to Y.`                                                                                    | transición inválida                                               | [L469](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L469)                                |
| 409  | `Cannot request or approve closure with pending cutoffs: ...`                                                                       | componentes pendientes                                            | [L267](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L267)                                |
| 409  | `Closure requires both final and normalized grades.`                                                                                | sin final                                                         | [L272](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L272)                                |
| 409  | `Cannot request or approve closure without recording extracurricular English.` / `... without a grade for extracurricular English.` | inglés pendiente                                                  | [L279](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L279)                                |
| 409  | periodo no escribible                                                                                                               | solicitud                                                         | [L63](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L63)                                  |
| 409  | `Academic period "..." is CLOSED and cannot change tracking records.`                                                               | cerrar/devolver                                                   | [`tracking-context.service.ts`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L139)     |
| 409  | `The academic period is closed: reopen it before changing its records`                                                              | periodo cerrado para la IES (trigger)                             | [migración](../../../app/prisma/migrations/20261215000000_grading_rules/migration.sql#L172)                               |
| 401  | Guard de autenticación                                                                                                              | Sin Bearer válido, sesión inexistente/expirada o usuario inactivo | [`authenticated-user.service.ts`](../../../app/src/modules/auth/services/authenticated-user.service.ts)                   |
| 403  | Permiso insuficiente                                                                                                                | El rol no tiene ninguno de los permisos de la ruta                | [`access.policy.ts`](../../../app/src/common/guards/access.policy.ts)                                                     |
| 429  | Throttler                                                                                                                           | Más de 100 peticiones por segundo                                 | [`throttle.ts`](../../../app/src/config/throttle.ts)                                                                      |
| 403  | `Invalid or missing CSRF token` (`code: INVALID_CSRF_TOKEN`)                                                                        | Escritura sin token CSRF válido                                   | [`csrf.ts`](../../../app/src/config/csrf.ts#L45)                                                                          |

## Postcondiciones

Estado nuevo y auditoría. `CLOSED` bloquea notas, métricas e inglés (aplicación y triggers).

## Contrato de API

**Headers:** `Authorization: Bearer <jwt>`, `X-CSRF-Token: <token>` (de `GET /api/v1/csrf-token`), `Content-Type: application/json`. **Cookies:** `csrf_client` y `csrf_token` (prefijo `__Host-` en producción). Path `id` (string 1–100). Sin query. Todas responden `200` con la [ficha detallada](record-query.md#modelo-de-respuesta); `400`, `401`, `403`, `404`, `409`, `429`.

<a id="post-request-closure"></a>

### `POST /api/v1/tracking-records/{id}/request-closure`

Sin body. Permiso `tracking-record:create`.

<a id="post-close"></a>

### `POST /api/v1/tracking-records/{id}/close`

Sin body. Permiso `tracking-record:review`.

<a id="post-return"></a>

### `POST /api/v1/tracking-records/{id}/return-for-correction`

Permiso `tracking-record:review`. Body estricto: `reason` string, requerido, 1–500 (recortado).

```json
// POST /api/v1/tracking-records/tr-ficticio-1/return-for-correction
{ "reason": "Confirmar la fecha del segundo corte" }
// 200 (extracto)
{ "id": "tr-ficticio-1", "status": "CORRECTION_PENDING", "returnComment": "Confirmar la fecha del segundo corte", "closedAt": null }
```

## Reglas de negocio

- **BR-TRK-026** Máquina de estados ([L450](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L450)).
- **BR-TRK-027** Completitud para solicitar y cerrar ([L252](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L252), [L279](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L279)).
- **BR-TRK-028** Devolver exige motivo y limpia `closedAt` ([`returnForCorrection`](../../../app/src/modules/academic-tracking/services/tracking-workflow.service.ts#L85)).
- **BR-TRK-029** Cerrar/devolver no dependen del plazo de notas; solo de que el periodo no esté cerrado (global en la aplicación; también por IES en BD) ([`close`](../../../app/src/modules/academic-tracking/services/tracking-workflow.service.ts#L70)).

## Componentes involucrados

`TrackingWorkflowService`, `TrackingContextService`, reglas, `PrismaTrackingRecordDao.updateStatus`, `AuditLogger`, `RiskEvaluator`, `EventPublisher`.

## Seguridad

Segregación de funciones: `tracking-record:create` solo `IES_OPERATOR`; `tracking-record:review` solo `ADMIN` (Supervisor recibe 403). Alcance 404. CSRF. Auditoría en transacción.

## Persistencia

`tracking_records`, `audit_logs`, riesgo; una transacción con `FOR UPDATE`. Restricciones: `tracking_records_closed_check`, `_observations_check`, `_return_comment_check`, trigger [`bdv_tracking_record_valid`](../../../app/prisma/tenant/migrations/20261215000100_grading_rules/migration.sql#L55) (exige solo componentes obligatorios; la aplicación es más estricta).

## Diagramas

```mermaid
flowchart LR
  OP["Operador IES"] --> U1(["UC-070 Solicitar cierre"])
  AD["Administrador"] --> U2(["UC-071 Aprobar y cerrar"])
  AD --> U3(["UC-072 Devolver"])
```

```mermaid
sequenceDiagram
  actor O as Operador
  actor A as Administrador
  participant S as WorkflowService
  participant DB as PostgreSQL
  O->>S: "POST request-closure"
  S->>DB: bloqueo, validación, estado y auditoría
  S-->>O: 200 CLOSURE_REQUESTED
  A->>S: "POST close"
  S->>DB: bloqueo, validación, estado y auditoría
  S-->>A: 200 CLOSED
```

```mermaid
flowchart TD
  A["Petición"] --> B{"Periodo permite la operación"}
  B -- "no" --> E["409"]
  B -- "sí" --> C{"Transición válida"}
  C -- "no" --> E
  C -- "sí" --> D{"Requiere completitud"}
  D -- "sí y falta algo" --> F["400 o 409"]
  D -- "no o completa" --> G["Cambiar estado, auditar, 200"]
```

```mermaid
stateDiagram-v2
  [*] --> OPEN
  OPEN --> CLOSURE_REQUESTED: solicitar
  CORRECTION_PENDING --> CLOSURE_REQUESTED: solicitar
  CLOSURE_REQUESTED --> CLOSED: cerrar
  CLOSURE_REQUESTED --> CORRECTION_PENDING: devolver
  CLOSED --> CORRECTION_PENDING: devolver
```

## Pruebas

- **Existentes:** [`workflow spec`](../../../app/src/modules/academic-tracking/services/tracking-workflow.service.spec.ts) (flujo, bloqueos, inglés); [`e2e`](../../../app/test/academic-tracking.e2e-spec.ts) (permisos, ciclo, `applies=false`); [`integration`](../../../app/test/academic-tracking.integration-spec.ts) (trigger, carrera cierre/corrección).
- **No cubiertos:** periodo cerrado para la IES; plazo vencido tras devolución; `CLOSED` de periodo cerrado; opcional pendiente por HTTP con mensaje.
- **Recomendados:** pruebas de F-TRK-003 y F-TRK-004.

## Trazabilidad

| Comportamiento     | Archivo                      | Clase o función       | Evidencia                                                                                     |
| ------------------ | ---------------------------- | --------------------- | --------------------------------------------------------------------------------------------- |
| Solicitar          | tracking-workflow.service.ts | `requestClosure`      | [L49](../../../app/src/modules/academic-tracking/services/tracking-workflow.service.ts#L49)   |
| Cerrar             | idem                         | `close`               | [L70](../../../app/src/modules/academic-tracking/services/tracking-workflow.service.ts#L70)   |
| Devolver           | idem                         | `returnForCorrection` | [L85](../../../app/src/modules/academic-tracking/services/tracking-workflow.service.ts#L85)   |
| Aplicar transición | idem                         | `applyTransition`     | [L123](../../../app/src/modules/academic-tracking/services/tracking-workflow.service.ts#L123) |
