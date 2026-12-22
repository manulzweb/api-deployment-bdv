# Estados del beneficiario

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Actualizado en `refactor/beneficiary-statuses` con los cuatro estados y la causa del estado (decisión de negocio de David).

## Identificación

- Casos de uso: [UC-045](../../use-cases/beneficiaries/UC-045-change-status.md), [UC-046](../../use-cases/beneficiaries/UC-046-reverse-benefit-loss.md), [UC-047](../../use-cases/beneficiaries/UC-047-apply-promotion-outcome.md)
- Dominio: beneficiaries · Estado: **Implementado** (la causa `CONDONATION` la asigna el dominio condonation)

## Objetivo

Cambiar el estado según una tabla de transiciones, con causa, motivo, fecha de efecto, historial y auditoría.

El beneficiario tiene cuatro estados: `ACTIVE` y los tres que pidió negocio. La causa (`statusCause`) conserva lo que antes eran estados aparte:

| Estado      | Significado                    | Causas                                                        |
| ----------- | ------------------------------ | ------------------------------------------------------------- |
| `ACTIVE`    | Activo                         | ninguna (`null`)                                              |
| `SUSPENDED` | Suspendido / Congelado         | `SUSPENSION` (suspensión), `DEFERRAL` (congelado o aplazado)  |
| `WITHDRAWN` | Retirado / Perdió el beneficio | `WITHDRAWAL` (retiro), `BENEFIT_LOSS` (pérdida del beneficio) |
| `GRADUATED` | Egresado / Condonado           | `GRADUATION` (egreso), `CONDONATION` (condonación cerrada)    |

La migración `20261221220000_merge_beneficiary_statuses` convirtió los datos: `DEFERRED`→`SUSPENDED`+`DEFERRAL`, `BENEFIT_LOST`→`WITHDRAWN`+`BENEFIT_LOSS` y `CONDONED`→`GRADUATED`+`CONDONATION`, en el beneficiario y en cada fila del historial.

## Actores

`ADMIN`, `IES_OPERATOR`, `SUPERVISOR` (solo reversión). Sistema de promoción (UC-047).

## Precondiciones

Beneficiario accesible y transición permitida.

## Disparador

`PATCH /api/v1/beneficiaries/{id}/status`, o ejecución de promoción.

## Ruta feliz

1. Seguridad común: basta `students:manage` **o** `benefit:reverse` ([`beneficiaries.controller.ts:217`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts#L217)).
2. Validación con `updateBeneficiaryStatusSchema`: la causa debe ser del estado pedido ([`update-beneficiary-status.schema.ts:7`](../../../app/src/modules/beneficiaries/schemas/update-beneficiary-status.schema.ts#L7)).
3. Lectura, alcance y comprobación de rol y transición ([`beneficiaries.service.ts:253`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L253)).
4. En la transacción de la IES se relee y se vuelve a comprobar.
5. Actualización condicional (`WHERE id AND status = anterior AND status_cause = anterior`) e inserción en el historial con la causa nueva ([`prisma-beneficiary.dao.ts:243`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L243)).
6. Auditoría `STATUS_CHANGE` con estado, causa y motivo. Responde `200`.

## Flujos alternativos

- Pérdida del beneficio (`SUSPENDED`/`SUSPENSION` → `WITHDRAWN`/`BENEFIT_LOSS`): solo `ADMIN` (Secretaría). Como antes, la pérdida solo sigue a una suspensión.
- Reversión de pérdida (`WITHDRAWN`/`BENEFIT_LOSS` → `SUSPENDED`/`SUSPENSION`, UC-046): solo `ADMIN` o `SUPERVISOR`; no reactiva. Un retiro con causa `WITHDRAWAL` no se puede reabrir.
- Egreso manual (`ACTIVE` → `GRADUATED`/`GRADUATION`): solo `ADMIN`; el `IES_OPERATOR` solo egresa a un estudiante por la promoción.
- Promoción: `advanceSemesterForPromotion` cambia `currentSemester` y audita `UPDATE` sin revisar el estado; `graduateForPromotion` aplica la tabla (`ACTIVE` → `GRADUATED`/`GRADUATION`, también para el `IES_OPERATOR` que ejecuta la promoción) y audita `STATUS_CHANGE` ([`beneficiaries.service.ts:299-385`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L299), llamadas en [`promotion-execution.service.ts:195-225`](../../../app/src/modules/promotions/services/promotion-execution.service.ts#L195)). Ambos usan la transacción recibida y no comprueban alcance por sí mismos.
- Condonación: el cierre del plan mantiene `GRADUATED` y cambia la causa de `GRADUATION` a `CONDONATION` fuera de esta tabla ([`closure.dao.ts:38`](../../../app/src/modules/condonation-plans/dao/closure.dao.ts#L38)).

## Flujos de excepción

| HTTP | Mensaje                                                              | Condición                                                                                                          | Origen                                                                                                                      |
| ---- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| 400  | errores de validación                                                | estado o causa desconocidos, causa de otro estado, sin causa fuera de `ACTIVE`, motivo vacío, fecha inválida       | [`update-beneficiary-status.schema.ts`](../../../app/src/modules/beneficiaries/schemas/update-beneficiary-status.schema.ts) |
| 403  | `This role cannot perform the requested status change.`              | `SUPERVISOR` fuera de la reversión, reversión por otro rol, o `IES_OPERATOR` que pide `BENEFIT_LOSS` o `GRADUATED` | [`beneficiaries.service.ts:663`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L663)                      |
| 404  | ver [consulta](search-and-detail.md)                                 | inaccesible (antes de evaluar la transición)                                                                       | [`beneficiaries.service.ts:253`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L253)                      |
| 409  | `A beneficiary cannot change from X (causa) to Y (causa).`           | transición no permitida, incluido el mismo estado y `CONDONATION`                                                  | [`beneficiaries.service.ts:640`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L640)                      |
| 409  | `The beneficiary status changed meanwhile; read it again and retry.` | carrera (cambió el estado o la causa)                                                                              | [`beneficiaries.service.ts:423`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L423)                      |
| 409  | `IES "<id>" is not ready...`                                         | IES sin esquema                                                                                                    | [`beneficiaries.service.ts:376-391`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L376)                  |

## Postcondiciones

Estado nuevo, una fila de historial y una entrada de auditoría. La cuenta del estudiante y sus sesiones no cambian (F-BEN-014).

## Contrato de API

### PATCH /api/v1/beneficiaries/{id}/status

Cabeceras y cookies como en el [registro](registration.md#post-apiv1beneficiaries). Cuerpo estricto:

| Campo           | Restricciones                                                                   |
| --------------- | ------------------------------------------------------------------------------- |
| `status`        | `ACTIVE`, `SUSPENDED`, `WITHDRAWN`, `GRADUATED`                                 |
| `cause`         | obligatoria salvo en `ACTIVE` (que no la admite); debe ser una causa del estado |
| `reason`        | recortado, 1–500                                                                |
| `effectiveDate` | `YYYY-MM-DD`, sin rango                                                         |

Respuesta `200`: objeto beneficiario. Códigos: 200, 400, 401, 403, 404, 409, 429.

```json
{
  "status": "SUSPENDED",
  "cause": "DEFERRAL",
  "reason": "Congela el semestre",
  "effectiveDate": "2026-12-11"
}
```

Respuesta: `{"id":"b-demo","status":"SUSPENDED","statusCause":"DEFERRAL","...":"resto de campos"}`. Toda respuesta de beneficiario incluye `statusCause` (`null` en `ACTIVE`).

## Reglas de negocio

| ID         | Regla                                                                                                                                                 | Código                                                                                                       |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| BR-BEN-021 | Tabla de transiciones por estado y causa; `WITHDRAWN`/`WITHDRAWAL` y `GRADUATED` son finales; de `WITHDRAWN` solo sale la reversión de `BENEFIT_LOSS` | [`status-transitions.ts:37-84`](../../../app/src/modules/beneficiaries/rules/status-transitions.ts#L37)      |
| BR-BEN-022 | `SUPERVISOR` solo revierte; la reversión es de `ADMIN` o `SUPERVISOR`; la pérdida y el egreso manual son de `ADMIN`                                   | [`beneficiaries.service.ts:663`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L663)       |
| BR-BEN-023 | Cambio por comparación y escritura (estado y causa), con historial y auditoría                                                                        | [`prisma-beneficiary.dao.ts:243`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L243) |
| BR-BEN-024 | La causa `CONDONATION` solo se alcanza desde `GRADUATED`/`GRADUATION` por el cierre de condonación                                                    | [`closure.dao.ts:38`](../../../app/src/modules/condonation-plans/dao/closure.dao.ts#L38)                     |
| BR-BEN-025 | La promoción avanza el semestre con auditoría                                                                                                         | [`beneficiaries.service.ts:299`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L299)       |
| BR-BEN-026 | La graduación por promoción respeta la tabla                                                                                                          | [`beneficiaries.service.ts:337`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L337)       |
| BR-BEN-027 | Cada estado admite solo sus causas (también por `CHECK` en la base de datos)                                                                          | [`status-transitions.ts:49`](../../../app/src/modules/beneficiaries/rules/status-transitions.ts#L49)         |

## Componentes involucrados

[`beneficiaries.controller.ts`](../../../app/src/modules/beneficiaries/beneficiaries.controller.ts), [`beneficiaries.service.ts`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts), [`status-transitions.ts`](../../../app/src/modules/beneficiaries/rules/status-transitions.ts), [`prisma-beneficiary.dao.ts`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts), [`promotion-execution.service.ts`](../../../app/src/modules/promotions/services/promotion-execution.service.ts), [`closure.dao.ts`](../../../app/src/modules/condonation-plans/dao/closure.dao.ts).

## Seguridad

Cadena común a las rutas del dominio: middleware CSRF (cabecera `X-CSRF-Token` más cookies, obligatorio en `POST`/`PATCH`, [`csrf.ts:34-64`](../../../app/src/config/csrf.ts#L34); las únicas exenciones son health y rutas de auth, [`app.setup.ts`](../../../app/src/app.setup.ts)) → autenticación Bearer con sesión → límite de tasa de 100 peticiones por segundo por usuario o IP ([`throttle.ts:7`](../../../app/src/config/throttle.ts#L7)) → permiso (`@RequirePermission`, denegación por defecto) → validación Zod (`StandardSchemaValidationPipe`, [`app.setup.ts`](../../../app/src/app.setup.ts)) → alcance (`ScopeService`, [`scope.service.ts`](../../../app/src/modules/auth/services/scope.service.ts)) en el servicio.
Un `IES_OPERATOR` ya no puede fijar `GRADUATED` (salvo por la promoción) ni la pérdida del beneficio; sí puede registrar un retiro (`WITHDRAWAL`), que es final (F-BEN-011, mitigado en parte).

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
  ACTIVE --> SUSPENDED: SUSPENSION o DEFERRAL
  SUSPENDED --> ACTIVE
  ACTIVE --> WITHDRAWN: WITHDRAWAL
  SUSPENDED --> WITHDRAWN: WITHDRAWAL, o BENEFIT_LOSS desde SUSPENSION (ADMIN)
  WITHDRAWN --> SUSPENDED: reversión de BENEFIT_LOSS (ADMIN o SUPERVISOR)
  ACTIVE --> GRADUATED: GRADUATION (promoción o ADMIN)
  GRADUATED --> GRADUATED: cierre de condonación, causa CONDONATION
  WITHDRAWN --> [*]: WITHDRAWAL
  GRADUATED --> [*]
```

## Pruebas

- Existentes: `status-transitions.spec.ts` (matriz completa), `beneficiaries.service.spec.ts` (`updateStatus`), `update-beneficiary-status.schema.spec.ts`, `beneficiaries.e2e-spec.ts` (reversión y roles), `beneficiaries.integration-spec.ts` (carrera, auditoría).
- `beneficiaries.service.spec.ts` cubre además los roles (pérdida, egreso y reversión) y `graduateForPromotion`.
- No cubiertos en estos archivos: `advanceSemesterForPromotion` directamente; efectos sobre la cuenta.

## Trazabilidad

| Comportamiento | Archivo                                                                                                      | Clase o función             | Evidencia      |
| -------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------- | -------------- |
| Transiciones   | [`status-transitions.ts:74`](../../../app/src/modules/beneficiaries/rules/status-transitions.ts#L74)         | `isAllowedStatusTransition` | unitaria       |
| Rol            | [`beneficiaries.service.ts:640`](../../../app/src/modules/beneficiaries/beneficiaries.service.ts#L640)       | `assertStatusTransition`    | unitaria y e2e |
| Carrera        | [`prisma-beneficiary.dao.ts:243`](../../../app/src/modules/beneficiaries/dao/prisma-beneficiary.dao.ts#L243) | `changeStatus`              | integración    |
