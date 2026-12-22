# Diagrama: flujo de autenticación

> **CONFIDENCIAL.** Documento de una auditoría de seguridad autorizada. Uso restringido al equipo del proyecto y a quienes éste autorice. No contiene secretos ni datos personales. Flujo reconstruido por lectura estática; los valores por defecto de better-auth no se verificaron en ejecución.
>
> Versiones: `main` @ `4c8631c`, `origin/develop` @ `f967dee`.

## 1. Login y petición autenticada (main, con diferencias de develop anotadas)

```mermaid
sequenceDiagram
  participant B as Navegador
  participant N as Nest (CORS, CSRF, throttle global)
  participant BA as better-auth
  participant DB as PostgreSQL
  participant R as Redis (solo develop)
  B->>N: POST /api/v1/auth/login con correo y contrasena
  Note over N: main: zod y throttle global 100 por segundo, sin bloqueo por cuenta
  N->>R: develop: LoginThrottle reserva intento por correo e IP
  R-->>N: permitido o 429 con Retry-After
  N->>BA: auth.api.signInEmail
  BA->>DB: lee user y account, verifica hash
  BA->>DB: hook session.create.before exige usuario ACTIVE
  BA-->>B: Set-Cookie de sesion HttpOnly
  B->>N: POST /api/v1/auth/refresh con cookie
  N->>BA: auth.api.getToken
  BA-->>B: JWT EdDSA de 10 minutos con sub y sid
  B->>N: peticion con Authorization Bearer y X-CSRF-Token en escrituras
  N->>N: capas 1 y 2 firma y claims del JWT
  N->>DB: capas 3 y 4 sesion viva y usuario ACTIVE (develop puede usar cache Redis)
  N->>N: capa 5 permiso y capa 6 alcance, 404 fuera de alcance
```

## 2. Recuperación e invitación

```mermaid
sequenceDiagram
  participant U as Usuario o ADMIN
  participant N as Nest
  participant BA as better-auth
  participant DB as PostgreSQL
  participant M as Correo SMTP
  U->>N: POST /auth/forgot-password (3 por minuto por IP)
  N->>BA: requestPasswordReset
  BA->>DB: crea verification con vigencia de 15 minutos
  BA->>M: enlace FRONTEND_URL/reset-password?token
  N-->>U: mensaje uniforme siempre
  U->>N: POST /auth/reset-password (5 por minuto por IP, politica de complejidad)
  N->>BA: resetPassword con token de un solo uso
  BA->>DB: actualiza hash
  Note over BA,DB: main no revoca sesiones previas. develop revoca (revokeSessionsOnPasswordReset)
  N-->>U: confirmacion
  Note over U,N: Invitacion: ADMIN crea usuario sin contrasena, token de 48 horas por el mismo flujo
```

## 3. Rutas nativas y puntos débiles

```mermaid
flowchart LR
  C[Cliente] -->|/api/v1/auth/*| P[Pipeline Nest: CSRF excepto auth, zod, throttle, auditoria]
  C -->|/api/auth/*| E[Express crudo: toNodeHandler de better-auth]
  E -.->|sin throttle de Nest, sin zod, sin auditoria| W1[ID-005 API-002]
  E -.->|limite nativo en memoria| W2[DX-007]
  P --> A[Auth del controlador]
  A -->|login| L[Limite de login: develop con Redis y respaldo PostgreSQL]
```

Hallazgos relacionados: ID-001, ID-002, ID-003, ID-004, ID-005, ID-006, ID-008, ID-012, API-001, API-002, API-003, DX-001, DX-007, DX-013. Detalle y estado por rama en `../authentication.md`.
