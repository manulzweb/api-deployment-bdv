# Contenedores (C4, nivel 2). Actual

```mermaid
flowchart LR
  front[Frontend] --> nginx[Proxy HTTPS]
  nginx --> api[API NestJS]
  api --> pg[(PostgreSQL: public y un esquema por universidad)]
  api --> rs[(Redis seguridad: límites, sesiones y colas)]
  api --> rc[(Redis caché)]
  worker[Worker NestJS y BullMQ] --> rs
  worker --> pg
  worker --> smtp[SMTP]
  api --> smtp
  mig[Vigilante de universidades] -->|DDL y vistas| pg
  api --> ev[(Volumen de evidencias)]
  api --> rep[(Volumen de reportes)]
  worker --> rep
```
