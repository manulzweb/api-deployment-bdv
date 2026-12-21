# Autenticación

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Texto: [authentication.md](../../security/authentication.md).

```mermaid
sequenceDiagram
  participant C as Cliente
  participant A as API
  participant B as BetterAuth
  participant D as PostgreSQL
  C->>A: POST /api/v1/auth/login
  A->>B: signInEmail (auth.api)
  B->>D: verificar hash y status ACTIVE
  B->>D: insertar session
  B-->>C: 200, cookie de sesion y token en el cuerpo
  C->>A: POST /api/v1/auth/refresh (cookie)
  A->>B: getToken
  B-->>C: JWT EdDSA de 10 min con sub y sid
  C->>A: peticion con Authorization Bearer
  A->>A: verificar firma, iss, aud, exp
  A->>D: leer session y user
  alt sesion o usuario no validos
    A-->>C: 401
  else validos
    A-->>C: sigue a autorizacion
  end
```
