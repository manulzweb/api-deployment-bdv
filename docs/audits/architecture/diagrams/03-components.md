# Componentes de un módulo (C4, nivel 3). Actual

```mermaid
flowchart TB
  c[Controlador: ruta, permiso y Zod] --> s[Servicio: caso de uso]
  s --> r[Reglas puras]
  s --> t[TransactionRunner]
  s --> d[DAO abstracto]
  s --> a[AuditLogger]
  s --> e[EventPublisher]
  pd[DAO Prisma] -.implementa.-> d
  fd[DAO en memoria para pruebas] -.implementa.-> d
  pd --> db[(PostgreSQL)]
```
