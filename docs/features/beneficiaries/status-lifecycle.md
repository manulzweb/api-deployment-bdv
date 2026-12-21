# Estados del beneficiario

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado por lectura de código; las pruebas no se ejecutaron.

## Identificación

- Casos de uso: [UC-045](../../use-cases/beneficiaries/UC-045-change-status.md), [UC-046](../../use-cases/beneficiaries/UC-046-reverse-benefit-loss.md), [UC-047](../../use-cases/beneficiaries/UC-047-apply-promotion-outcome.md)
- Dominio: beneficiaries · Estado: **Implementado** (`CONDONED` lo asigna el dominio condonation)

## Objetivo

Cambiar el estado según una tabla de transiciones, con motivo, fecha de efecto, historial y auditoría.

## Actores

`ADMIN`, `IES_OPERATOR`, `SUPERVISOR` (solo reversión). Sistema de promoción (UC-047).

## Precondiciones

Beneficiario accesible y transición permitida.

## Disparador

`PATCH /api/v1/beneficiaries/{id}/status`, o ejecución de promoción.

## Ruta feliz

1. Seguridad común: basta `students:manage` **o** `benefit:reverse` ([`beneficiaries.controller.ts:217`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts#L217)).
2. Validación con `updateBeneficiaryStatusSchema` ([`update-beneficiary-status.schema.ts:5-11`](../../../app/src/modules/beneficiaries/schemas/update-beneficiary-status.schema.ts#L5)).
3. Lectura, alcance y comprobación de rol y transición ([`beneficiaries.service.ts:235-236`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L235)).
4. En la transacción de la IES se relee y se vuelve a comprobar ([`beneficiaries.service.ts:238-240`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L238)).
5. Actualización condicional (`WHERE id AND status = anterior`) e inserción en el historial ([`prisma-beneficiary.dao.ts:226-253`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L226)).
6. Auditoría `STATUS_CHANGE` con motivo ([`beneficiaries.service.ts:253-266`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L253)). Responde `200`.

## Flujos alternativos

- Reversión de pérdida (`BENEFIT_LOST` → `SUSPENDED`): solo `ADMIN` o `SUPERVISOR`; no reactiva.
- Promoción: `advanceSemesterForPromotion` cambia `currentSemester` y audita `UPDATE` sin revisar el estado; `graduateForPromotion` aplica la tabla (`ACTIVE` → `GRADUATED`) y audita `STATUS_CHANGE` ([`beneficiaries.service.ts:272-361`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L272), llamadas en [`promotion-execution.service.ts:195-225`](../../../app/src/modules/promotions/services/promotion-execution.service.ts#L195)). Ambos usan la transacción recibida y no comprueban alcance por sí mismos.
- Condonación: el cierre del plan pasa `GRADUATED` → `CONDONED` fuera de esta tabla ([`closure.dao.ts:35-58`](../../../app/src/modules/condonation-plans/dao/closure.dao.ts#L35)).

## Flujos de excepción

| HTTP | Mensaje                                                              | Condición                                                    | Origen                                                                                                                      |
| ---- | -------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 400  | errores de validación                                                | estado desconocido, motivo vacío, fecha inválida             | [`update-beneficiary-status.schema.ts`](../../../app/src/modules/beneficiaries/schemas/update-beneficiary-status.schema.ts) |
| 403  | `This role cannot perform the requested status change.`              | `SUPERVISOR` fuera de la reversión, o reversión por otro rol | [`beneficiaries.service.ts:610-616`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L610)                  |
| 404  | ver [consulta](search-and-detail.md)                                 | inaccesible (antes de evaluar la transición)                 | [`beneficiaries.service.ts:235`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L235)                      |
| 409  | `A beneficiary cannot change from X to Y.`                           | transición no permitida, incluido el mismo estado            | [`beneficiaries.service.ts:617-621`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L617)                  |
| 409  | `The beneficiary status changed meanwhile; read it again and retry.` | carrera                                                      | [`beneficiaries.service.ts:405-409`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L405)                  |
| 409  | `IES "<id>" is not ready...`                                         | IES sin esquema                                              | [`beneficiaries.service.ts:376-391`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L376)                  |

## Postcondiciones

Estado nuevo, una fila de historial y una entrada de auditoría. La cuenta del estudiante y sus sesiones no cambian (F-BEN-014).

## Contrato de API

### PATCH /api/v1/beneficiaries/{id}/status

Cabeceras y cookies como en el [registro](registration.md#post-apiv1beneficiaries). Cuerpo estricto:

| Campo           | Restricciones                                                                           |
| --------------- | --------------------------------------------------------------------------------------- |
| `status`        | `ACTIVE`, `DEFERRED`, `SUSPENDED`, `BENEFIT_LOST`, `WITHDRAWN`, `GRADUATED`, `CONDONED` |
| `reason`        | recortado, 1–500                                                                        |
| `effectiveDate` | `YYYY-MM-DD`, sin rango                                                                 |

Respuesta `200`: objeto beneficiario. Códigos: 200, 400, 401, 403, 404, 409, 429.

```json
{
  "status": "SUSPENDED",
  "reason": "Suspensión académica",
  "effectiveDate": "2026-12-11"
}
```

Respuesta: `{"id":"b-demo","status":"SUSPENDED","...":"resto de campos"}`.

## Reglas de negocio

| ID         | Regla                                                                                  | Código                                                                                                           |
| ---------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| BR-BEN-021 | Tabla de transiciones; `WITHDRAWN`, `GRADUATED`, `CONDONED` son finales en este módulo | [`status-transitions.ts:18-28`](../../../app/src/modules/beneficiaries/rules/status-transitions.ts#L18)          |
| BR-BEN-022 | `SUPERVISOR` solo revierte; la reversión es de `ADMIN` o `SUPERVISOR`                  | [`beneficiaries.service.ts:602-616`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L602)       |
| BR-BEN-023 | Cambio por comparación y escritura, con historial y auditoría                          | [`prisma-beneficiary.dao.ts:231-248`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L231) |
| BR-BEN-024 | `CONDONED` solo se alcanza desde `GRADUATED` por el cierre de condonación              | [`closure.dao.ts:35-58`](../../../app/src/modules/condonation-plans/dao/closure.dao.ts#L35)                      |
| BR-BEN-025 | La promoción avanza el semestre con auditoría                                          | [`beneficiaries.service.ts:272-307`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L272)       |
| BR-BEN-026 | La graduación por promoción respeta la tabla                                           | [`beneficiaries.service.ts:310-361`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L310)       |

## Componentes involucrados

[`beneficiaries.controller.ts`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts), [`beneficiaries.service.ts`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts), [`status-transitions.ts`](../../../app/src/modules/beneficiaries/rules/status-transitions.ts), [`prisma-beneficiary.dao.ts`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts), [`promotion-execution.service.ts`](../../../app/src/modules/promotions/services/promotion-execution.service.ts), [`closure.dao.ts`](../../../app/src/modules/condonation-plans/dao/closure.dao.ts).

## Seguridad

Cadena común a las rutas del dominio: middleware CSRF (cabecera `X-CSRF-Token` más cookies, obligatorio en `POST`/`PATCH`, [`csrf.ts:34-64`](../../../app/src/config/csrf.ts#L34); las únicas exenciones son health y rutas de auth, [`app.setup.ts`](../../../app/src/app.setup.ts)) → autenticación Bearer con sesión → límite de tasa de 100 peticiones por segundo por usuario o IP ([`throttle.ts:7`](../../../app/src/config/throttle.ts#L7)) → permiso (`@RequirePermission`, denegación por defecto) → validación Zod (`StandardSchemaValidationPipe`, [`app.setup.ts`](../../../app/src/app.setup.ts)) → alcance (`ScopeService`, [`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts)) en el servicio.
Un `IES_OPERATOR` puede fijar manualmente `GRADUATED`, `WITHDRAWN` o `BENEFIT_LOST` sin validación académica (F-BEN-011).

## Persistencia

`<ies>.beneficiaries`, `<ies>.beneficiary_status_history`, `public.audit_logs` en una transacción. No se bloquea la fila antes: decide la actualización condicional.

## Diagramas

```mermaid
flowchart LR
  A["ADMIN"] --> U45(["UC-045 Cambiar estado"])
  O["IES_OPERATOR"] --> U45
  A --> U46(["UC-046 Revertir pérdida"])
  S["SUPERVISOR"] --> U46
  P["Promoción"] --> U47(["UC-047 Aplicar promoción"])
```

```mermaid
sequenceDiagram
  actor U as Usuario
  participant S as BeneficiariesService
  participant DB as PostgreSQL
  U->>S: PATCH status
  S->>DB: leer y validar alcance, rol y transicion
  S->>DB: BEGIN y releer
  S->>DB: UPDATE condicional e historial
  S->>DB: auditoria y COMMIT
  S-->>U: 200
```

```mermaid
flowchart TD
  A["Petición válida"] --> B{"Accesible?"}
  B -- no --> E["404"]
  B -- sí --> C{"Rol autorizado?"}
  C -- no --> F["403"]
  C -- sí --> D{"Transición permitida?"}
  D -- no --> G["409"]
  D -- sí --> T{"Estado sin cambios desde la lectura?"}
  T -- no --> G
  T -- sí --> H["Guardar, auditar y 200"]
```

```mermaid
stateDiagram-v2
  [*] --> ACTIVE
  ACTIVE --> DEFERRED
  DEFERRED --> ACTIVE
  ACTIVE --> SUSPENDED
  SUSPENDED --> ACTIVE
  SUSPENDED --> BENEFIT_LOST
  BENEFIT_LOST --> SUSPENDED
  ACTIVE --> WITHDRAWN
  ACTIVE --> GRADUATED
  GRADUATED --> CONDONED
  WITHDRAWN --> [*]
  CONDONED --> [*]
```

## Pruebas

- Existentes: `status-transitions.spec.ts` (matriz completa), `beneficiaries.service.spec.ts` (`updateStatus`), `update-beneficiary-status.schema.spec.ts`, `beneficiaries.e2e-spec.ts` (reversión y roles), `beneficiaries.integration-spec.ts` (carrera, auditoría).
- No cubiertos en estos archivos: `advanceSemesterForPromotion` y `graduateForPromotion` directamente; efectos sobre la cuenta.
- Recomendados: unitarias de los dos métodos de promoción.

## Trazabilidad

| Comportamiento | Archivo                                                                                                          | Clase o función             | Evidencia   |
| -------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------- | ----------- |
| Transiciones   | [`status-transitions.ts:31-36`](../../../app/src/modules/beneficiaries/rules/status-transitions.ts#L31)          | `isAllowedStatusTransition` | unitaria    |
| Rol            | [`beneficiaries.service.ts:602-622`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L602)       | `assertStatusTransition`    | e2e         |
| Carrera        | [`prisma-beneficiary.dao.ts:226-253`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L226) | `changeStatus`              | integración |
