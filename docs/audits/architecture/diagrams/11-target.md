# Arquitectura propuesta. Objetivo

```mermaid
flowchart LR
  api[API] --> pg[(PostgreSQL)]
  api --> q[(Redis: colas)]
  q --> worker[Worker]
  worker -->|genera fichas faltantes por lotes| pg
  worker -->|riesgo y reportes| pg
  mig[Vigilante] -->|vistas solo si hace falta, con límite de espera| pg
  chk[Revisión periódica] -->|copias, worker y tareas atrasadas| pg
  chk --> aviso[Aviso por canal propio]
  ci[Comprobaciones automáticas] -->|bloquean el PR| repo[Repositorio]
```
