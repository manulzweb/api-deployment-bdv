# Frecuencia de registro de bienestar

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

## Identificación

- **Casos de uso:** [UC-110](../../use-cases/student-support/UC-110-view-wellbeing-frequency.md), [UC-111](../../use-cases/student-support/UC-111-configure-wellbeing-frequency.md)
- **Dominio:** student-support (wellbeing) · **Estado:** Implementado. Sin prueba contra PostgreSQL.

## Objetivo

Definir cada cuántos meses (1 a 12) se registra un nuevo conjunto de indicadores en una ficha de seguimiento y consultar el ciclo actual.

## Actores

Consultar: `wellbeing:view` (ADMIN, IES_OPERATOR). Configurar: `ies:configure` (ADMIN).

## Precondiciones

Ficha existente y en alcance. Para configurar: periodo no cerrado, ficha `OPEN` o `CORRECTION_PENDING` y ningún indicador registrado en ella.

## Disparador

El administrador fija el intervalo antes de la primera medición.

## Ruta feliz (configurar)

1. `PATCH /api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency` con `months` y `reason`.
2. Guardas, CSRF, Zod `frequencySchema`.
3. Ficha en alcance y periodo no cerrado globalmente.
4. En transacción de la IES: bloqueo de periodo y configuración (`FOR SHARE`) y de la ficha (`FOR UPDATE`).
5. `INSERT ... ON CONFLICT DO UPDATE` condicionado a que no existan indicadores ([DAO](../../../app/src/modules/wellbeing/dao/prisma-wellbeing-indicator.dao.ts#L99)).
6. Auditoría `UPDATE` / `WellbeingFrequency` con valor anterior, nuevo y motivo.
7. `200` con `{months, cycle}`.

## Flujos alternativos

- `GET`: `months` es `null` si no se configuró; entonces `cycle` es 1.
- Con intervalo, `cycle` es `null` fuera de las fechas del periodo; dentro, `floor(meses transcurridos / months) + 1` por mes calendario en `America/Bogota` ([cycle](../../../app/src/modules/wellbeing/rules/wellbeing-cycle.ts#L11)).

## Flujos de excepción

| HTTP      | Mensaje                                                | Condición                                                      | Origen                                                                                                  |
| --------- | ------------------------------------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 400       | Zod                                                    | `months` fuera de 1 a 12, `reason` vacío o >500                | [schema](../../../app/src/modules/wellbeing/schemas/frequency.schema.ts#L4)                             |
| 401 / 403 | guardas                                                |                                                                |                                                                                                         |
| 404       | `Tracking record "<id>" does not exist.` o `Not Found` | inexistente o fuera de alcance                                 | [tracking context](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L76) |
| 409       | `The frequency is frozen after the first indicator.`   | ya hay indicadores                                             | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L74)                                  |
| 409       | periodo cerrado o ficha no editable                    | ver [indicadores](wellbeing-indicators.md#flujos-de-excepción) | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L245)                                 |
| 500       | `Internal server error`                                | ficha sin periodo académico                                    | [DAO](../../../app/src/modules/wellbeing/dao/prisma-wellbeing-indicator.dao.ts#L95)                     |

## Postcondiciones

Intervalo guardado y auditado.

## Contrato de API

Headers: `Authorization: Bearer <token>`; `PATCH` además `X-CSRF-Token`, cookies CSRF y JSON. Path: `trackingRecordId` (1 a 100). Sin query.

### GET /api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency

Respuesta `{months: int|null, cycle: int|null}`. Códigos 200, 400, 401, 403, 404.

```json
{ "months": null, "cycle": 1 }
```

### PATCH /api/v1/tracking-records/{trackingRecordId}/wellbeing-frequency

Body estricto: `months` entero 1 a 12; `reason` texto recortado 1 a 500. Códigos 200, 400, 401, 403, 404, 409.

```json
{ "months": 2, "reason": "Revisión bimestral" }
```

```json
{ "months": 2, "cycle": 1 }
```

## Reglas de negocio

| ID         | Regla                                              | Código                                                                               |
| ---------- | -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| BR-STS-030 | Intervalo entero de 1 a 12 meses                   | [schema](../../../app/src/modules/wellbeing/schemas/frequency.schema.ts#L3), CHECK   |
| BR-STS-031 | Congelado tras el primer indicador de la ficha     | [DAO](../../../app/src/modules/wellbeing/dao/prisma-wellbeing-indicator.dao.ts#L109) |
| BR-STS-032 | Sin intervalo hay una medición por ficha (ciclo 1) | [cycle](../../../app/src/modules/wellbeing/rules/wellbeing-cycle.ts#L19)             |
| BR-STS-033 | Con intervalo, solo hay ciclo dentro del periodo   | [cycle](../../../app/src/modules/wellbeing/rules/wellbeing-cycle.ts#L20)             |

## Componentes involucrados

[Controller](../../../app/src/modules/wellbeing/wellbeing.controller.ts#L69), [Service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L60), `TrackingContextService`, [PrismaWellbeingIndicatorDao](../../../app/src/modules/wellbeing/dao/prisma-wellbeing-indicator.dao.ts#L84) (enlazado en [module](../../../app/src/modules/wellbeing/wellbeing.module.ts#L15)).

## Seguridad

Capas comunes a todos los endpoints: prefijo `/api/v1` ([app.setup.ts](../../../app/src/app.setup.ts#L47)); autorización deny-by-default y `@RequirePermission` ([require-permission.decorator.ts](../../../app/src/common/decorators/require-permission.decorator.ts)); permisos por rol ([enums](../../../app/src/common/enums/index.ts)); límite de 100 peticiones por segundo por cuenta (o IP sin usuario) ([throttle.ts](../../../app/src/config/throttle.ts), [client-throttler.guard.ts](../../../app/src/common/guards/client-throttler.guard.ts)); las escrituras exigen además `X-CSRF-Token` ([csrf.ts](../../../app/src/config/csrf.ts), exenciones en [app.setup.ts](../../../app/src/app.setup.ts#L74)). Formatos de error: ver [índice de API](../../api/student-support.md#errores-comunes). Alcance por ficha (`assertStudentAccess`). Configurar reutiliza `ies:configure`. El motivo es texto libre y queda en auditoría (F-STS-020). El nombre de esquema se interpola con `raw` tras validarse en `TenantPrismaService`; los valores van enlazados.

## Persistencia

`wellbeing_frequencies` (PK `tracking_record_id`, CHECK 1 a 12, [migración](../../../app/prisma/tenant/migrations/20261221140000_wellbeing_frequency/migration.sql)); lectura de `tracking_records`, `public.academic_periods`, `public.period_ies_configs`, `wellbeing_indicators`; `public.audit_logs`. Transaccional.

## Diagramas

```mermaid
flowchart LR
  A["ADMIN"] --> U1(("UC-110 Consultar frecuencia"))
  O["IES_OPERATOR"] --> U1
  A --> U2(("UC-111 Configurar frecuencia"))
```

```mermaid
sequenceDiagram
  actor A as ADMIN
  participant S as WellbeingService
  participant DB as Esquema IES
  A->>S: PATCH wellbeing-frequency
  S->>DB: ficha y periodo
  S->>DB: BEGIN, bloqueos, upsert, auditoría, COMMIT
  S-->>A: months y cycle
```

```mermaid
flowchart TD
  A["PATCH"] --> B{"Ficha editable y periodo abierto"}
  B -- no --> C["409"]
  B -- sí --> D{"Hay indicadores"}
  D -- sí --> C
  D -- no --> E["Guardar y auditar"]
```

```mermaid
stateDiagram-v2
  [*] --> Configurable
  Configurable --> Configurable: PATCH
  Configurable --> Congelada: primer indicador
```

## Pruebas

- Existentes: [e2e](../../../app/test/wellbeing.e2e-spec.ts#L203) (DAO en memoria: permisos, 400, ciclo, 404 ajeno, congelado), [cycle.spec](../../../app/src/modules/wellbeing/rules/wellbeing-cycle.spec.ts).
- No cubiertos: SQL de `frequency` y `setFrequency` contra PostgreSQL; registro en ciclo 2; registro fuera del periodo (409); auditoría del cambio.
- Recomendados: los anteriores (F-STS-021).

## Trazabilidad

| Comportamiento | Archivo                                                                | Clase o función      | Evidencia           |
| -------------- | ---------------------------------------------------------------------- | -------------------- | ------------------- |
| Consultar      | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L60) | `frequency`          | `currentCycle`      |
| Configurar     | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L67) | `configureFrequency` | bloqueo y auditoría |
