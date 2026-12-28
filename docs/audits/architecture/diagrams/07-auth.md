# Autenticación y autorización. Actual

```mermaid
sequenceDiagram
  participant F as Frontend
  participant A as API
  participant L as Límite de acceso
  participant B as better-auth
  participant R as Redis o PostgreSQL
  F->>A: POST login
  A->>L: Reservar intento por correo e IP
  L->>R: Contador
  A->>B: Verificar contraseña
  B-->>F: Cookies de sesión y JWT de 10 min
  F->>A: Petición posterior
  A->>B: Firma EdDSA, emisor y audiencia
  A->>R: Usuario, rol y alcance vigentes
  A->>A: Permiso declarado o 403
  A->>A: Universidad o estudiante propio, o 404
```
