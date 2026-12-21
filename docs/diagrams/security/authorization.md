# Autorización

> Rama documentada: `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Texto: [authorization.md](../../security/authorization.md). El orden de CSRF es anterior a los guards y el del throttler posterior.

```mermaid
flowchart TD
  R["Petición /api/v1"] --> H["Helmet, CORS, cookies"]
  H --> CS{"CSRF válido o ruta exenta"}
  CS -->|no| E403A["403"]
  CS -->|sí| PUB{"@Public"}
  PUB -->|sí| TH
  PUB -->|no| AU{"JWT, sesión y usuario válidos"}
  AU -->|no| E401["401 (no consume cuota)"]
  AU -->|sí| PE{"Permiso del rol, Can.Anyone"}
  PE -->|no| E403B["403 (no consume cuota)"]
  PE -->|sí| TH{"Throttler por cuenta o IP"}
  TH -->|excedido| E429["429"]
  TH -->|ok| ZOD{"Esquema Zod"}
  ZOD -->|no| E400["400"]
  ZOD -->|sí| SC{"Alcance IES o estudiante"}
  SC -->|fuera| E404["404"]
  SC -->|dentro| RU{"Reglas de rol y estado"}
  RU -->|no| E409["403 o 409"]
  RU -->|sí| OK["Persistencia y auditoría"]
```
