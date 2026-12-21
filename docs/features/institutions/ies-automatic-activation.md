# Activación automática de IES al asignar un modelo

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

| Campo        | Valor                                             |
| ------------ | ------------------------------------------------- |
| Casos de uso | UC-023                                            |
| Nombre       | Activación automática de IES al asignar un modelo |
| Dominio      | institutions                                      |
| Estado       | Implementado                                      |

## Objetivo

Pasar a `ACTIVE` una IES en `DRAFT` cuando se le asigna su primer modelo de calificación publicado.

## Actores

Sistema (disparado por quien asigna el modelo).

## Precondiciones

Asignación de modelo completada.

## Disparador

Llamada interna desde `GradingModelAssignmentsService` ([`grading-model-assignments.service.ts:251`](../../../app/src/modules/grading-models/services/grading-model-assignments.service.ts#L251)); no hay endpoint propio.

## Ruta feliz

1. El módulo de modelos termina la asignación y llama directamente a `handleGradingModelPublished` (no usa evento).
2. `IesService` abre transacción y lee la IES ([`ies.service.ts:126`](../../../app/src/modules/ies/ies.service.ts#L126)).
3. Si está en `DRAFT`, la pasa a `ACTIVE`.
4. Audita `STATUS_CHANGE` con un motivo generado que incluye el modelo y la versión.

## Flujos alternativos

- IES en `ACTIVE` o `INACTIVE`: se devuelve sin cambios ni auditoría.

## Flujos de excepción

El código no registra filtro de excepciones propio: el cuerpo es el de NestJS (`statusCode`, `message`, `error`).

| HTTP | Mensaje                 | Condición y origen                                                       |
| ---- | ----------------------- | ------------------------------------------------------------------------ |
| 404  | IES "…" does not exist. | [`ies.service.ts:163`](../../../app/src/modules/ies/ies.service.ts#L163) |

## Postcondiciones

IES `ACTIVE`. La llamada ocurre fuera de la transacción de la asignación: si fallara, la asignación permanecería.

## Contrato de API

No expone endpoints (contrato interno `GradingModelPublishedEvent`: `iesId`, `gradingModelId`, `version`, `userId?`, [`ies.types.ts:14`](../../../app/src/modules/ies/ies.types.ts#L14)).

## Reglas de negocio

- **BR-INS-07**: La primera publicación/asignación de modelo activa una IES en DRAFT; es idempotente ([`ies.service.ts:126`](../../../app/src/modules/ies/ies.service.ts#L126)).

## Componentes involucrados

`IesService`, `GradingModelAssignmentsService` (dominio grading-promotion).

## Seguridad

- **Autenticación y controles de entrada:** Hereda la del endpoint que asigna el modelo (dominio grading-promotion).
- **Autorización y permiso:** Sin permiso propio.
- **Roles:** Quien pueda asignar modelos.
- **Alcance:** La IES de la asignación.
- **Validaciones:** No aplica.
- **Abuso:** No aplica.
- **Auditoría:** `STATUS_CHANGE` con `userId` del evento.
- **Riesgos:** El comentario de [`grading-model-assignments.service.ts:249`](../../../app/src/modules/grading-models/services/grading-model-assignments.service.ts#L249) afirma que `EventPublisher` es un no-op, pero está cableado a `InProcessEventPublisher` ([`common.module.ts:10`](../../../app/src/common/common.module.ts#L10)).

## Persistencia

`public.ies` y `public.audit_logs` en una transacción.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A["Sistema"]
  A --> U0(["Activar IES al asignar modelo"])
```

### Secuencia (ruta feliz)

```mermaid
sequenceDiagram
  participant G as GradingAssignments
  participant S as IesService
  participant DB as PostgreSQL
  G->>S: handleGradingModelPublished
  S->>DB: leer IES
  S->>DB: ACTIVE y auditoria
```

### Actividad

```mermaid
flowchart TD
  X["Modelo asignado"] --> D{"IES en DRAFT"}
  D -- no --> F["Sin cambios"]
  D -- si --> U["Activar y auditar"]
```

### Estados

```mermaid
stateDiagram-v2
  DRAFT --> ACTIVE: modelo asignado
```

## Pruebas

**Existentes:** `ies.service.spec.ts` («activates the IES once when its grading model is published»).

**No cubierto:** Fallo de la activación tras confirmar la asignación.

**Recomendadas:** Prueba de integración entre asignación y activación.

## Trazabilidad

| Comportamiento   | Archivo                                                                                                                                  | Clase o función               | Evidencia              |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ---------------------- |
| Solo desde DRAFT | [`ies.service.ts:129`](../../../app/src/modules/ies/ies.service.ts#L129)                                                                 | `handleGradingModelPublished` | retorno temprano       |
| Llamada directa  | [`grading-model-assignments.service.ts:251`](../../../app/src/modules/grading-models/services/grading-model-assignments.service.ts#L251) | `announce`                    | invocación al servicio |
