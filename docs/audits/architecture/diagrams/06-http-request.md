# Solicitud HTTP. Actual

```mermaid
sequenceDiagram
  participant F as Frontend
  participant A as API
  participant G as Guards
  participant S as Servicio
  participant D as DAO
  participant P as PostgreSQL
  F->>A: Petición con cookie
  A->>A: Helmet, CORS, CSRF y límite
  A->>G: Sesión, permiso y alcance
  G->>S: Datos validados con Zod
  S->>P: BEGIN en el esquema de la universidad
  S->>D: Leer con bloqueo y aplicar reglas
  D->>P: Escritura
  S->>P: Auditoría y COMMIT
  S-->>F: Respuesta sin datos restringidos
```
