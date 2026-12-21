# Límites de confianza

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Texto: [threat-model.md](../../security/threat-model.md). El proxy y la red pública son supuestos.

```mermaid
flowchart TB
  subgraph Z0["Zona no confiable"]
    U["Navegador o cliente HTTP"]
  end
  subgraph Z1["Borde (fuera del repositorio)"]
    P["Proxy con TLS"]
  end
  subgraph Z2["Proceso API"]
    N["Rutas /api/auth/*: solo controles de better-auth"]
    V["Rutas /api/v1: controles de Nest"]
  end
  subgraph Z3["Datos"]
    DB[("PostgreSQL, un solo rol")]
    F[("Evidencias, modo 0600")]
  end
  subgraph Z4["Externo"]
    S["SMTP"]
  end
  U --> P
  P --> N
  P --> V
  N --> DB
  V --> DB
  V --> F
  V --> S
```
