# Cálculo de notas, estado académico y advertencias

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Fuente: código. [Índice de API](../../api/academic-tracking.md).

## Identificación

- **Caso de uso:** [UC-069](../../use-cases/academic-tracking/UC-069-calculate-grades-and-status.md) (interno)
- **Dominio:** academic-tracking · **Estado:** Implementado

## Objetivo

Derivar nota estimada, final, normalizada (0–100), estado académico y advertencias no bloqueantes.

## Actores

Sistema.

## Precondiciones

Versión de modelo de la ficha cargada.

## Disparador

Guardado o corrección de nota y actualización de métricas.

## Ruta feliz

1. Toma solo las notas `SUBMITTED`.
2. **Estimada:** agregado de lo cargado. **Final:** solo si todos los componentes (incluidos opcionales) están enviados.
3. Acota a la escala sin redondear; normaliza `(nota-min)/(max-min)*100`.
4. Determina el estado sobre valores exactos.
5. Trunca a 2 decimales para guardar ([`PureGradeCalculator`](../../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L75)).

| Modelo                   | Agregado                                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| `CUTOFFS` `WEIGHTED`     | media ponderada; la estimada divide por el peso cargado, la final por el peso total menos el excluido |
| `CUTOFFS` `CUMULATIVE`   | último acumulado por posición                                                                         |
| `CUTOFFS` `PROGRESS`     | último acumulado; con `projectProgress`, la estimada es `valor*100/avance` (la final no se proyecta)  |
| `SINGLE_GRADE` `DIRECT`  | primera nota                                                                                          |
| `SINGLE_GRADE` `AVERAGE` | media simple o ponderada                                                                              |

Componente sin calificar: con `EXCLUDE` se descuenta su peso; con `ZERO` cuenta como `max(0, scaleMin)` (en acumulados se conserva el acumulado anterior; si no hay ninguno, el mínimo).

## Flujos alternativos

Sin notas enviadas, estimada `null` (salvo `ZERO` con sin calificar). Si todos los componentes están sin calificar con `EXCLUDE`, la final es `null` y la ficha no puede cerrarse (F-TRK-005).

## Flujos de excepción

No genera errores HTTP. El error por observaciones ausentes lo aplica la regla BR-TRK-016 en los casos que lo invocan.

## Postcondiciones

Valores listos para persistir; `academicStatus` `null` = "En curso" (`IN_PROGRESS` en la API).

## Contrato de API

No expone endpoint; su resultado viaja en la [ficha](record-query.md#modelo-de-respuesta) y en `warnings[]` (`code`, `message`, `componentId?`, `previousGrade?`, `currentGrade?`, `drop?`).

## Reglas de negocio

- **BR-TRK-017** Los borradores no intervienen ([L78](../../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L78)).
- **BR-TRK-018** Fórmulas por tipo de modelo ([L125](../../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L125)).
- **BR-TRK-019** Final solo con todos los componentes enviados ([L112](../../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L112)).
- **BR-TRK-020** Decisión con decimales exactos; almacenamiento truncado a 2 ([L308](../../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L308)).
- **BR-TRK-021** Con final: `PASSED` si `>= passingGrade` y sin exceso de perdidas, si no `FAILED` (la asistencia no influye). Sin final: `AT_RISK` si estimada < `riskThreshold` (o `passingGrade`), asistencia baja o exceso de perdidas; si no, `null` ([L329](../../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L329)).
- **BR-TRK-022** `SHARP_GRADE_DROP`: solo `CUTOFFS`, al enviar/corregir, si la caída respecto al último corte anterior enviado y calificado es **mayor** que el 20 % del rango de la escala ([L348](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L348)).
- `LOW_ATTENDANCE` (BR-TRK-023) solo se emite al actualizar [métricas](metrics-english.md).

## Componentes involucrados

[`grade-calculator.ts`](../../../app/src/modules/academic-tracking/rules/grade-calculator.ts), [`tracking-model-helpers.ts`](../../../app/src/modules/academic-tracking/rules/tracking-model-helpers.ts), [`tracking-validation.rules.ts`](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts).

## Seguridad

Sin superficie propia; las entradas calculadas se rechazan en los DTO estrictos.

## Persistencia

No escribe; el servicio que lo invoca guarda `estimated_grade`, `final_grade`, `normalized_grade`, `academic_status` (`Decimal(5,2)`).

## Diagramas

```mermaid
flowchart LR
  SYS["Sistema"] --> U(["UC-069 Calcular notas y estado"])
```

```mermaid
sequenceDiagram
  participant S as Servicio
  participant C as GradeCalculator
  participant V as Reglas
  S->>C: calculate(modelo, versión, notas, métricas)
  C-->>S: estimada, final, normalizada, estado
  S->>V: detectar advertencias
  V-->>S: warnings
```

```mermaid
flowchart TD
  A["Notas SUBMITTED"] --> B{"Todos los componentes"}
  B -- "sí" --> C{"Final disponible"}
  C -- "sí" --> D{"Aprueba y sin exceso de perdidas"}
  D -- "sí" --> P["PASSED"]
  D -- "no" --> F["FAILED"]
  C -- "no" --> R
  B -- "no" --> R{"Señal de riesgo"}
  R -- "sí" --> X["AT_RISK"]
  R -- "no" --> N["null"]
```

## Pruebas

- **Existentes:** [`grade-calculator.spec.ts`](../../../app/src/modules/academic-tracking/rules/grade-calculator.spec.ts) (M1–M3, promedio, `ZERO`/`EXCLUDE`, truncado, umbrales); [`validation spec`](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.spec.ts) (caída).
- **No cubiertos:** promedio ponderado; `DIRECT` aislado; todo sin calificar con `EXCLUDE`; escala con mínimo distinto de 0; umbral exacto del 20 %.
- **Recomendados:** pruebas de esos casos límite.

## Trazabilidad

| Comportamiento | Archivo                      | Clase o función           | Evidencia                                                                                  |
| -------------- | ---------------------------- | ------------------------- | ------------------------------------------------------------------------------------------ |
| Cálculo        | grade-calculator.ts          | `calculate`               | [L76](../../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L76)            |
| Estado         | idem                         | `determineAcademicStatus` | [L329](../../../app/src/modules/academic-tracking/rules/grade-calculator.ts#L329)          |
| Caída brusca   | tracking-validation.rules.ts | `detectSharpGradeDrop`    | [L348](../../../app/src/modules/academic-tracking/rules/tracking-validation.rules.ts#L348) |
