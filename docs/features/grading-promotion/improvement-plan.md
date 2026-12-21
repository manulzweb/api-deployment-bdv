# Plan de mejora por no promoción

> Rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- **UC:** UC-096
- **Dominio:** grading-promotion
- **Estado:** Implementado como creación automática y lectura. Este módulo no permite editarlo ni cerrarlo.

## Objetivo

Dejar una alerta y una tarea de seguimiento cuando un beneficiario no es promovido y permitir consultarla.

## Actores

Sistema (crea); `ADMIN`, `SUPERVISOR`, `IES_OPERATOR` de la IES y el `STUDENT` titular (consultan).

## Precondiciones

Promoción `NOT_PROMOTED` visible para el usuario.

## Disparador

Alta de la promoción; `GET /promotions/{id}/improvement-plan`.

## Ruta feliz

1. Al [ejecutar](promotion-execution.md), en la misma transacción se crea `alerts` (`id` = id de la promoción, tipo `NOT_PROMOTED`) y `tasks` (mismo `id`, tipo `IMPROVEMENT_PLAN`, descripción fija, `assigneeId` y `createdById` = quien ejecutó, sin fecha límite).
2. En la consulta: autenticación y `reports:view`.
3. Se carga la promoción y se aplica `assertStudentAccess`.
4. En la transacción del tenant se busca la tarea por `id`, beneficiario, `alertId` y tipo.
5. 200 con la tarea más `periodId` y `semester` (semestre anterior).

## Flujos alternativos

No aplica: hay un único camino de lectura.

## Flujos de excepción

| HTTP | Mensaje                            | Condición             | Origen                                                                                              |
| ---- | ---------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------- |
| 403  | —                                  | sin `reports:view`    | guard                                                                                               |
| 404  | `Promotion "{id}" does not exist.` | promoción inexistente | `promotion-context.service.ts:164`                                                                  |
| 404  | `Not Found`                        | fuera de alcance      | `scope.service.ts`                                                                                  |
| 404  | `Improvement plan not found.`      | promovido o sin tarea | [`improvement.service.ts`](../../../app/src/modules/promotions/services/improvement.service.ts#L17) |

## Postcondiciones

La lectura no modifica datos.

## Contrato de API

### GET /api/v1/promotions/{id}/improvement-plan

Header `Authorization`. Path `id` (1–100). Permiso `reports:view`. Códigos 200/400/401/403/404.

```json
{
  "id": "00000000-0000-4000-8000-000000000080",
  "beneficiaryId": "00000000-0000-4000-8000-000000000070",
  "periodId": "00000000-0000-4000-8000-000000000010",
  "semester": 3,
  "status": "OPEN",
  "description": "Review the unmet requirements for semester 3, agree on corrective actions with the student and reassess progress before the next promotion.",
  "assigneeId": "00000000-0000-4000-8000-000000000040",
  "alertId": "00000000-0000-4000-8000-000000000080"
}
```

## Reglas de negocio

- **BR-GRP-043** Toda `NOT_PROMOTED` abre alerta y plan de mejora con el mismo identificador ([`improvement.dao.ts`](../../../app/src/modules/promotions/dao/improvement.dao.ts#L7), `prisma-promotion.dao.ts:470`).

## Componentes involucrados

`ImprovementService`, `ImprovementDao` (clase concreta sobre Prisma tenant), `PromotionContextService`.

## Seguridad

JWT + sesión, `reports:view`, alcance por beneficiario. Sin auditoría de lectura ni límite específico.

## Persistencia

Tablas tenant `alerts` y `tasks`. El tipo `NOT_PROMOTED` no figura en el enum `AlertType` de la aplicación (F-GRP-024).

## Diagramas

```mermaid
flowchart LR
  Y["Sistema"] --> C["Crear plan de mejora"]
  U["Personal o estudiante titular"] --> R["UC-096 Consultar plan"]
```

```mermaid
sequenceDiagram
  participant U as Usuario
  participant S as ImprovementService
  participant D as Tenant
  U->>S: GET improvement-plan
  S->>D: promoción y alcance
  S->>D: buscar tarea
  S-->>U: 200 o 404
```

```mermaid
flowchart TD
  P{"Promoción visible"} -- No --> E["404"]
  P -- Sí --> T{"Tarea de mejora"}
  T -- No --> E
  T -- Sí --> OK["200"]
```

El ciclo de vida de la tarea y la alerta pertenece al dominio de monitoreo.

## Pruebas

- Existentes: `promotions.integration-spec.ts` (crea una `NOT_PROMOTED` y lee el plan).
- No cubiertos: endpoint HTTP, alcance del estudiante y de otra IES, 404 de un promovido.
- Recomendados: e2e de los anteriores.

## Trazabilidad

| Comportamiento | Archivo                                                                                             | Clase o función       | Evidencia                     |
| -------------- | --------------------------------------------------------------------------------------------------- | --------------------- | ----------------------------- |
| Creación       | [`improvement.dao.ts`](../../../app/src/modules/promotions/dao/improvement.dao.ts#L7)               | `openImprovementPlan` | `alert.create`, `task.create` |
| Lectura        | [`improvement.service.ts`](../../../app/src/modules/promotions/services/improvement.service.ts#L11) | `read`                | alcance y 404                 |
