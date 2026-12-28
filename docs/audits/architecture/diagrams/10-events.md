# Eventos internos. Actual

```mermaid
sequenceDiagram
  participant S as Servicio
  participant P as PostgreSQL
  participant E as Bus en memoria
  participant H as Suscriptor
  S->>P: COMMIT
  S->>E: Publicar
  E->>H: Ejecutar en orden
  alt Falla o el proceso muere
    H-->>E: Solo queda un log, sin reintento
  else Correcto
    H->>P: Fichas, evaluación o avisos
  end
```
