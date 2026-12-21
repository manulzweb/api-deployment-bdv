# Excepciones de promoción

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- **UC:** UC-091, UC-092, UC-093
- **Dominio:** grading-promotion
- **Estado:** Implementado (limitaciones F-GRP-008, 015, 019).

## Objetivo

Solicitar y resolver la excepción que permite promover a quien no cumple las reglas.

## Actores

Solicitan `ADMIN` e `IES_OPERATOR`; resuelve solo `ADMIN`; consultan además `SUPERVISOR`.

## Precondiciones

Evaluación existente, sin promoción ejecutada ni solicitud previa; para resolver, estado `PENDING`.

## Disparador

`POST /promotion-exceptions`, `POST …/{id}/approve|reject`, `GET`.

## Ruta feliz

1. El operador envía `evaluationId` y `reason`; autenticación, `promotion:run`, CSRF, Zod.
2. Se carga la evaluación y se comprueba alcance.
3. Transacción del tenant: bloqueo de la evaluación; `assertCanRequestException`; alta `PENDING`; auditoría `CREATE`.
4. 201 con la solicitud consolidada.
5. El administrador aprueba: bloqueo de la excepción, `assertCanReviewException`, `status`, revisor, fecha y comentario; auditoría `STATUS_CHANGE`.
6. 200. La excepción aprobada se usa al [ejecutar](promotion-execution.md).

## Flujos alternativos

Rechazo con `reason` obligatorio. Listado con filtros; operador limitado a su IES; estudiante recibe lista vacía y 404 en detalle.

## Flujos de excepción

| HTTP | Mensaje                                                                                                    | Condición                                                  | Origen (`promotion-evaluator.rules.ts`) |
| ---- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | --------------------------------------- |
| 400  | errores Zod                                                                                                | cuerpo inválido                                            | `promotion-input.schema.ts`             |
| 403  | —                                                                                                          | resolver sin `promotion:approve-exception`                 | guard                                   |
| 404  | `Promotion evaluation "{id}" does not exist.` / `Promotion exception "{id}" does not exist.` / `Not Found` | inexistente o fuera de alcance                             | `promotion-context.service.ts:124`      |
| 409  | `Cannot request an exception because promotion has already been executed.`                                 | ya promovido                                               | `:341`                                  |
| 409  | `Beneficiary is already classified as ELIGIBLE and does not need a promotion exception.`                   | efectiva `ELIGIBLE` y calculada distinta de `NOT_ELIGIBLE` | `:351`                                  |
| 409  | `An exception request ({status}) already exists…`                                                          | ya existe                                                  | `:356`                                  |
| 409  | `Cannot review this exception because promotion has already been executed.`                                | ya promovido                                               | `:371`                                  |
| 409  | `Only PENDING exception requests can be reviewed; current status is …`                                     | ya resuelta                                                | `:376`                                  |

## Postcondiciones

Una solicitud por `(beneficiario, periodo)` y por evaluación; un rechazo es definitivo (F-GRP-019).

## Contrato de API

Cabeceras y errores: ver [catálogo](grading-model-catalog.md#contrato-de-api).

**Respuesta (elemento):** `id, iesId, iesName, evaluationId, beneficiaryId, beneficiaryName, documentNumber, programId, programName, periodId, periodCode, currentSemester, programDurationSemesters, computedClassification, effectiveClassification, reason, status, requestedById, requestedByName, requestedAt, reviewedById, reviewedByName, reviewedAt, reviewComment, createdAt, updatedAt`.

| Endpoint                                         | Permiso                                                         | Entrada                                                                                           | Códigos                 |
| ------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------- |
| `POST /api/v1/promotion-exceptions`              | `promotion:run`                                                 | `evaluationId` (1–100), `reason` (1–500)                                                          | 201/400/401/403/404/409 |
| `GET /api/v1/promotion-exceptions`               | `promotion:run`, `promotion:approve-exception` o `reports:view` | query `page, limit, iesId, periodId, beneficiaryId, status (PENDING\|APPROVED\|REJECTED), search` | 200/400/401/403         |
| `GET /api/v1/promotion-exceptions/{id}`          | igual                                                           | path `id`                                                                                         | 200/400/401/403/404     |
| `POST /api/v1/promotion-exceptions/{id}/approve` | `promotion:approve-exception`                                   | `comment?` (1–500); enviar `{}`                                                                   | 200/400/401/403/404/409 |
| `POST /api/v1/promotion-exceptions/{id}/reject`  | `promotion:approve-exception`                                   | `reason` (1–500)                                                                                  | 200/400/401/403/404/409 |

```json
{
  "evaluationId": "00000000-0000-4000-8000-000000000050",
  "reason": "Incapacidad certificada durante el periodo"
}
```

```json
{
  "id": "00000000-0000-4000-8000-000000000060",
  "status": "PENDING",
  "reason": "Incapacidad certificada durante el periodo",
  "reviewedById": null
}
```

(respuesta abreviada)

## Reglas de negocio

- **BR-GRP-034** No procede para elegibles ni tras ejecutar, y es única (`promotion-evaluator.rules.ts:335`).
- **BR-GRP-035** Solo se resuelven `PENDING` antes de ejecutar; rechazar exige motivo (`:363`).
- **BR-GRP-036** Solo `ADMIN` aprueba o rechaza ([`enums`](../../../app/src/common/enums/index.ts), `PERMISSIONS_BY_ROLE`).

## Componentes involucrados

`PromotionExceptionsService`, `PromotionContextService`, `PrismaPromotionDao` (Prisma, esquema tenant).

## Seguridad

JWT + sesión, permisos y alcance. No hay separación de funciones: un mismo `ADMIN` puede solicitar y aprobar (F-GRP-008). El motivo puede contener datos sensibles y se guarda en la excepción y en auditoría. Sin límite específico.

## Persistencia

`promotion_exceptions` (únicos `evaluation_id` y `(beneficiary_id, period_id)`; CHECK de motivo, revisor y comentario de rechazo). Las violaciones de unicidad se traducen a 409. La ejecución lee la excepción sin bloquearla (F-GRP-015).

## Diagramas

```mermaid
flowchart LR
  O["Operador IES"] --> R["UC-091 Solicitar"]
  A["Administrador"] --> R
  A --> D["UC-093 Resolver"]
  S["Supervisor"] --> Q["UC-092 Consultar"]
  O --> Q
  A --> Q
```

```mermaid
sequenceDiagram
  participant O as Operador
  participant S as ExceptionsService
  participant D as Tenant
  participant A as Admin
  O->>S: POST excepción
  S->>D: bloquear evaluación, validar, insertar
  S-->>O: 201 PENDING
  A->>S: POST approve
  S->>D: bloquear excepción, validar, actualizar
  S-->>A: 200 APPROVED
```

```mermaid
flowchart TD
  I["Solicitud"] --> P{"Ya promovido"}
  P -- Sí --> C["409"]
  P -- No --> E{"Elegible"}
  E -- Sí --> C
  E -- No --> U{"Ya existe"}
  U -- Sí --> C
  U -- No --> OK["PENDING"]
```

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> APPROVED
  PENDING --> REJECTED
  APPROVED --> [*]
  REJECTED --> [*]
```

## Pruebas

- Existentes: `promotion-evaluator.rules.spec.ts` (guardas), `promotions.e2e-spec.ts` (alta, duplicado, 403, 400, aprobación), `promotions.integration-spec.ts` (aprobación y CHECK de rechazo).
- No cubiertos: rechazo exitoso vía HTTP; autoaprobación; resolver una ya resuelta; carrera con ejecución.
- Recomendados: los anteriores.

## Trazabilidad

| Comportamiento | Archivo                                                                                                                | Clase o función             | Evidencia      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------- | -------------- |
| Solicitud      | [`promotion-exceptions.service.ts`](../../../app/src/modules/promotions/services/promotion-exceptions.service.ts#L41)  | `request`                   | bloqueo y alta |
| Resolución     | [`promotion-exceptions.service.ts`](../../../app/src/modules/promotions/services/promotion-exceptions.service.ts#L167) | `review`                    | auditoría      |
| Guardas        | [`promotion-evaluator.rules.ts`](../../../app/src/modules/promotions/rules/promotion-evaluator.rules.ts#L335)          | `assertCanRequestException` | 409            |
