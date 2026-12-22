# Indicadores de bienestar y proyecto de vida

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Verificado contra el código; las pruebas se leyeron, no se ejecutaron.

## Identificación

- **Casos de uso:** [UC-112](../../use-cases/student-support/UC-112-register-wellbeing-indicator.md), [UC-113](../../use-cases/student-support/UC-113-correct-wellbeing-indicator.md), [UC-114](../../use-cases/student-support/UC-114-list-record-indicators.md), [UC-115](../../use-cases/student-support/UC-115-view-wellbeing-indicator.md), [UC-116](../../use-cases/student-support/UC-116-view-wellbeing-history.md)
- **Dominio:** student-support (wellbeing) · **Estado:** Implementado.

## Objetivo

Registrar, corregir y consultar cuatro indicadores sensibles por ficha y ciclo.

## Actores

Registrar y corregir: IES_OPERATOR (`wellbeing:record`). Consultar: IES_OPERATOR y ADMIN (`wellbeing:view`). STUDENT y SUPERVISOR no acceden.

## Precondiciones

Ficha en alcance. Para escribir: periodo no cerrado (global ni para la IES), ficha `OPEN` o `CORRECTION_PENDING`; si hay intervalo, fecha dentro del periodo.

## Disparador

El operador diligencia la ficha.

## Ruta feliz (registrar)

1. `POST /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators`.
2. Guardas, CSRF, Zod `registerWellbeingIndicatorSchema`.
3. Ficha en alcance y periodo no cerrado globalmente.
4. Transacción de la IES: bloqueo de periodo y configuración (`FOR SHARE`), comprobación de cierres, bloqueo de la ficha (`FOR UPDATE`) y estado editable.
5. Ciclo actual; si es `null`, 409.
6. Comprueba que no exista (ficha, indicador, ciclo) e inserta con autor.
7. Auditoría `CREATE` sin el texto de la observación.
8. Tras el commit publica `wellbeing.indicator.changed` (sin suscriptores). Un disparador de base de datos encola el recálculo de riesgo.
9. `201` con `Location`.

## Flujos alternativos

- **Corrección:** bloqueos iguales; lee el valor vigente; si nada cambia responde sin escribir ni auditar; si solo cambia la observación, audita y no publica ([service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L268)). Se admite corregir indicadores de ciclos anteriores.
- **Lecturas:** por ficha (orden dimensión, indicador, id) e historial del becario (orden `createdAt DESC, id`), cada página con total en una transacción `REPEATABLE READ` ([DAO](../../../app/src/modules/wellbeing/dao/prisma-wellbeing-indicator.dao.ts#L247)).
- Filas anteriores a HU-12: `scale: null`, se leen pero no se corrigen.

## Flujos de excepción

| HTTP      | Mensaje                                                                                                                                                           | Condición                                                           | Origen                                                                                                   |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 400       | Zod                                                                                                                                                               | catálogo, escala, dimensión, observación, extras o fechas inválidas | [schema](../../../app/src/modules/wellbeing/schemas/wellbeing-indicator.schema.ts#L46)                   |
| 401 / 403 | guardas                                                                                                                                                           |                                                                     |                                                                                                          |
| 404       | `Tracking record "<id>" does not exist.`, `Beneficiary "<id>" does not exist.`, `Not Found`, `Wellbeing indicator "<id>" does not exist in this tracking record.` | inexistente o fuera de alcance                                      | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L389)                                  |
| 409       | `Academic period "<code>" is CLOSED and cannot change tracking records.`                                                                                          | cierre global previo                                                | [tracking context](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L122) |
| 409       | `The academic period is closed: ...` / `... closed for this IES: ...`                                                                                             | cierre detectado bajo bloqueo                                       | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L255)                                  |
| 409       | `The tracking record is <STATUS> and cannot be edited.`                                                                                                           | ficha no editable                                                   | [rules](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L70)               |
| 409       | `The reporting interval is not active.`                                                                                                                           | fuera del periodo con intervalo                                     | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L111)                                  |
| 409       | `The tracking record already has indicator X: correct it with PATCH instead.`                                                                                     | duplicado (o P2002)                                                 | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L121)                                  |
| 409       | `Wellbeing indicator "<id>" has no scale: ...`                                                                                                                    | fila antigua                                                        | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L288)                                  |
| 409       | mensaje del disparador                                                                                                                                            | regla de base de datos (P0001/23514)                                | [database-rule-conflict](../../../app/src/database/database-rule-conflict.ts)                            |

## Postcondiciones

Valor persistido con `registeredById`/`updatedById`; historial de cambios solo en auditoría.

## Contrato de API

Headers: `Authorization: Bearer <token>`; escrituras con `X-CSRF-Token`, cookies CSRF y JSON. Path ids de 1 a 100.

`Indicator` = `id, iesId, trackingRecordId, cycle, beneficiaryId, periodId, dimension, indicator, scale|null, value (string|int), notes|null, registeredById|null, updatedById|null, createdAt, updatedAt`.

### POST /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators

| Campo       | Restricción                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------- |
| `dimension` | `WELLBEING` \| `LIFE_PROJECT`                                                                       |
| `indicator` | `PHYSICAL_HEALTH`, `EMOTIONAL_SOCIAL` (WELLBEING); `GOALS_MOTIVATION`, `ACTION_PLAN` (LIFE_PROJECT) |
| `scale`     | `LEVEL` \| `NUMERIC`                                                                                |
| `value`     | `LOW                                                                                                | MEDIUM | HIGH` o entero 1 a 5 según escala |
| `notes`     | opcional o `null`; recortado, 1 a 1000, sin caracteres de control salvo tab, LF, CR                 |

```json
{
  "dimension": "WELLBEING",
  "indicator": "EMOTIONAL_SOCIAL",
  "scale": "NUMERIC",
  "value": 4,
  "notes": "Observación ficticia"
}
```

```json
{
  "id": "<uuid>",
  "iesId": "<ies>",
  "trackingRecordId": "<ficha>",
  "cycle": 1,
  "beneficiaryId": "<becario>",
  "periodId": "<periodo>",
  "dimension": "WELLBEING",
  "indicator": "EMOTIONAL_SOCIAL",
  "scale": "NUMERIC",
  "value": 4,
  "notes": "Observación ficticia",
  "registeredById": "<usuario>",
  "updatedById": "<usuario>",
  "createdAt": "2027-02-01T12:00:00.000Z",
  "updatedAt": "2027-02-01T12:00:00.000Z"
}
```

Códigos 201, 400, 401, 403, 404, 409.

### PATCH /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}

Body estricto: `scale` y `value` juntos; `notes` (`null` borra); `reason` opcional `DATA_ENTRY_ERROR|WRONG_SCALE|UPDATED_ASSESSMENT|OTHER`. Debe venir valor u observación. Respuesta `Indicator`. Códigos 200, 400, 401, 403, 404, 409.

```json
{ "scale": "LEVEL", "value": "HIGH", "reason": "UPDATED_ASSESSMENT" }
```

### GET /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators

Query `page` (≥1), `limit` (1 a 100, defecto 20). Respuesta `{data: Indicator[], meta}`. Códigos 200, 400, 401, 403, 404.

### GET /api/v1/tracking-records/{trackingRecordId}/wellbeing-indicators/{indicatorId}

Respuesta `Indicator`. Códigos 200, 400, 401, 403, 404.

### GET /api/v1/beneficiaries/{beneficiaryId}/wellbeing-indicators

Query: `page`, `limit`, `periodId`, `dimension`, `indicator` (catálogo), `from`, `to` (fecha de registro; sin hora = día completo en `-05:00`; `from` ≤ `to`). Códigos 200, 400, 401, 403, 404.

```
GET /api/v1/beneficiaries/<id>/wellbeing-indicators?dimension=LIFE_PROJECT&from=2027-02-01
```

## Reglas de negocio

| ID         | Regla                                                                        | Código                                                                                                                    |
| ---------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| BR-STS-040 | Catálogo cerrado de 4 indicadores ligados a su dimensión                     | [catalog](../../../app/src/modules/wellbeing/rules/wellbeing-catalog.ts#L11), CHECK                                       |
| BR-STS-041 | Valor coherente con la escala                                                | [catalog](../../../app/src/modules/wellbeing/rules/wellbeing-catalog.ts#L48), CHECK                                       |
| BR-STS-042 | Un valor por ficha, indicador y ciclo                                        | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L112), índice único                                     |
| BR-STS-043 | Escritura solo con periodo abierto y ficha editable, revalidado bajo bloqueo | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L245)                                                   |
| BR-STS-044 | Filas sin escala son de solo lectura                                         | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L287)                                                   |
| BR-STS-045 | La observación no entra en auditoría ni evento                               | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L377)                                                   |
| BR-STS-046 | El motivo de corrección es un código, no texto libre                         | [schema](../../../app/src/modules/wellbeing/schemas/wellbeing-indicator.schema.ts#L80)                                    |
| BR-STS-047 | Un indicador ausente significa sin información, no valor bajo                | contrato: no existe valor `NONE` ([schema](../../../app/src/modules/wellbeing/schemas/wellbeing-indicator.schema.ts#L25)) |

## Componentes involucrados

[Controller](../../../app/src/modules/wellbeing/wellbeing.controller.ts), [Service](../../../app/src/modules/wellbeing/wellbeing.service.ts), [DAO Prisma](../../../app/src/modules/wellbeing/dao/prisma-wellbeing-indicator.dao.ts), [Mapper](../../../app/src/modules/wellbeing/mapper/wellbeing-indicator.mapper.ts), `TrackingContextService`, `AuditLogger`, `EventPublisher`.

## Seguridad

Capas comunes a todos los endpoints: prefijo `/api/v1` ([app.setup.ts](../../../app/src/app.setup.ts#L47)); autorización deny-by-default y `@RequirePermission` ([require-permission.decorator.ts](../../../app/src/common/decorators/require-permission.decorator.ts)); permisos por rol ([enums](../../../app/src/common/enums/index.ts)); límite de 100 peticiones por segundo por cuenta (o IP sin usuario) ([throttle.ts](../../../app/src/config/throttle.ts), [client-throttler.guard.ts](../../../app/src/common/guards/client-throttler.guard.ts)); las escrituras exigen además `X-CSRF-Token` ([csrf.ts](../../../app/src/config/csrf.ts), exenciones en [app.setup.ts](../../../app/src/app.setup.ts#L74)). Formatos de error: ver [índice de API](../../api/student-support.md#errores-comunes). Permisos propios `wellbeing:*`, que no alcanzan estudiantes aunque tengan `reports:view`. Alcance por IES. Observaciones en texto plano; lecturas sin auditoría (F-STS-004) ni `Cache-Control: no-store` (F-STS-006).

## Persistencia

`wellbeing_indicators` del esquema de la IES (único `tracking_record_id, indicator, cycle`; CHECK de escala, catálogo y longitud cuando `scale` no es nulo; disparador `bdv_tracking_detail_valid` contra periodo cerrado y ficha `CLOSED`) ([migración](../../../app/prisma/tenant/migrations/20261218120000_wellbeing_scale/migration.sql)); `public.audit_logs`; cola `public.risk_jobs` por disparador. Orden de bloqueos: periodo, configuración, ficha.

## Diagramas

```mermaid
flowchart LR
  O["IES_OPERATOR"] --> U1(("UC-112 Registrar"))
  O --> U2(("UC-113 Corregir"))
  O --> U3(("UC-114 Listar por ficha"))
  O --> U4(("UC-115 Ver indicador"))
  O --> U5(("UC-116 Historial"))
  A["ADMIN"] --> U3
  A --> U4
  A --> U5
```

```mermaid
sequenceDiagram
  actor O as IES_OPERATOR
  participant S as WellbeingService
  participant DB as Esquema IES
  O->>S: POST wellbeing-indicators
  S->>DB: ficha en alcance y periodo
  S->>DB: BEGIN, bloqueos, ciclo, duplicado
  S->>DB: insertar, auditar, COMMIT
  S->>S: publicar evento
  S-->>O: 201
```

```mermaid
flowchart TD
  A["Escritura"] --> B{"En alcance"}
  B -- no --> C["404"]
  B -- sí --> D{"Periodo abierto y ficha editable"}
  D -- no --> E["409"]
  D -- sí --> F{"Duplicado o fuera de ciclo"}
  F -- sí --> E
  F -- no --> G["Guardar, auditar y publicar"]
```

```mermaid
stateDiagram-v2
  [*] --> Registrado
  Registrado --> Corregido: PATCH
  Corregido --> Corregido: PATCH
  Registrado --> Bloqueado: ficha o periodo cerrado
  Corregido --> Bloqueado: ficha o periodo cerrado
```

## Pruebas

- Existentes: [service.spec](../../../app/src/modules/wellbeing/wellbeing.service.spec.ts), [schema.spec](../../../app/src/modules/wellbeing/schemas/wellbeing-indicator.schema.spec.ts), [catalog.spec](../../../app/src/modules/wellbeing/rules/wellbeing-catalog.spec.ts), [mapper.spec](../../../app/src/modules/wellbeing/mapper/wellbeing-indicator.mapper.spec.ts), [e2e](../../../app/test/wellbeing.e2e-spec.ts) (DAO [en memoria](../../../app/test/support/in-memory-wellbeing.ts)), [integración](../../../app/test/wellbeing.integration-spec.ts) (CHECKs, rollback, cierres concurrentes, instantánea de paginación).
- No cubiertos: ciclos mayores que 1; corrección de un ciclo anterior.
- Recomendados: los anteriores.

## Trazabilidad

| Comportamiento | Archivo                                                                 | Clase o función               | Evidencia                    |
| -------------- | ----------------------------------------------------------------------- | ----------------------------- | ---------------------------- |
| Registro       | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L98)  | `register`                    | transacción                  |
| Corrección     | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L145) | `correct` / `applyCorrection` | auditoría con valor anterior |
| Bloqueos       | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L245) | `lockForWrite`                | cierres                      |
| Historial      | [service](../../../app/src/modules/wellbeing/wellbeing.service.ts#L203) | `listHistory`                 | filtros                      |
