# Periodos académicos

**Quién inicia:** Administrador, en **Periodos académicos**. Los demás roles consultan.

## Pasos

1. **Nuevo periodo**: queda **Programado**. Puede usar **Editar periodo**.
2. Las ventanas de autorreportes se definen en el formulario: deben caer en marzo, junio, septiembre o diciembre y no cruzarse. Solo se registran las fechas; no hay pantalla para diligenciar autorreportes.
3. **Abrir periodo**: pasa a **Abierto** y ya no vuelve a Programado.
4. **Cerrar periodo** (motivo opcional): pasa a **Cerrado**. Solo se puede editar el código.
5. **Reabrir periodo**: pide motivo y un nuevo plazo de notas en el futuro.

Reabrir el periodo no deshace los cierres ya aprobados de cada institución.

```mermaid
stateDiagram-v2
  [*] --> Programado: Nuevo periodo (Administrador)
  Programado --> Abierto: Abrir periodo
  Abierto --> Cerrado: Cerrar periodo
  Cerrado --> Abierto: Reabrir periodo
```
