# Cierre del periodo por institución

**Quién inicia:** Operador IES, con el periodo **Abierto**.

1. El Operador IES abre el periodo en **Periodos académicos** y pulsa **Solicitar cierre**. El estado pasa a **Cierre pendiente**.
2. El Administrador revisa la solicitud (pestaña **Pendientes** o las notificaciones).
3. El Administrador pulsa **Aprobar** (queda **Cerrado** para esa institución) o **Rechazar** con un motivo obligatorio (vuelve a **Abierto** y se puede solicitar otra vez).
4. Opcional: el Administrador usa **Ampliar plazo** con una fecha posterior y un motivo, si ni el periodo ni la institución están cerrados.

Un cierre aprobado no se puede deshacer desde la aplicación.

```mermaid
flowchart LR
  subgraph Operador[Operador IES]
    A[Solicitar cierre]
  end
  subgraph Administrador
    R{Revisa la solicitud}
    X[Ampliar plazo]
  end
  subgraph Estado[Estado de la institución en el periodo]
    O[Abierto]
    P[Cierre pendiente]
    C[Cerrado]
  end
  O --> A --> P --> R
  R -- Aprobar --> C
  R -- Rechazar con motivo --> O
  X -. nueva fecha .-> O
```
