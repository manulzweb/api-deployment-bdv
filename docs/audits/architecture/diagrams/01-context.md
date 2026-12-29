# Contexto (C4, nivel 1). Actual

```mermaid
flowchart LR
  est[Estudiante] --> front[Frontend web]
  oper[Operador de universidad] --> front
  adm[ADMIN y SUPERVISOR] --> front
  front -->|HTTPS| bdv[Backend Beca de tu Vida]
  bdv -->|SQL| pg[(PostgreSQL externo)]
  bdv -->|SMTP con TLS| mail[Servidor de correo]
  bdv -->|rclone opcional| rem[Almacén remoto de copias]
```
