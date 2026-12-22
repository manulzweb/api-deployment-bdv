# Plantillas de modelo de calificación

**Quién inicia:** Administrador, en **Plantilla de modelo**. Los demás roles consultan.

## Crear y publicar

1. Pulse **Crear plantilla**.
2. Avance por los pasos: Plantilla, Parámetros, Notas y pesos, Reglas, Simulador, Revisar y Asignar.
3. Elija el tipo: **Por cortes** (1 a 6) o **Nota única**. Los pesos deben sumar 100.
4. El **Simulador** muestra un resultado estimado, no oficial.
5. Pulse **Publicar versión**. No se puede deshacer.

No hay un botón para crear una versión nueva de un modelo publicado, ni para archivar.

## Asignar a una institución

1. Pulse **Asignar a una institución** o **Nueva asignación**.
2. Elija **Versión publicada**, **Institución**, **Aplica a** (toda la institución o un programa), **Rige desde el periodo** y escriba el **Motivo**.
3. La asignación anterior pasa de **Vigente** a **Cerrada**.

El periodo elegido no puede estar cerrado y debe ser posterior al de la asignación vigente.

```mermaid
flowchart LR
  subgraph Administrador
    A[Crear plantilla] --> S[Probar en el simulador]
    S --> P[Publicar versión]
    P --> G[Asignar a una institución]
  end
  subgraph Estados
    B[Borrador] --> PU[Publicada]
    V[Asignación Vigente] --> C[Asignación Cerrada]
  end
  A --> B
  P --> PU
  G --> V
```
