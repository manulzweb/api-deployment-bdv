# C4 nivel 2: contenedores

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Explicación en [containers.md](../../architecture/containers.md). La topología de despliegue está en [deployment.md](deployment.md).

```mermaid
flowchart TB
  web["Frontend web<br/>[externo]"]
  subgraph sys["Beca de tu Vida - backend"]
    api["API<br/>[Contenedor: Node 22, NestJS 12, Express 5]<br/>HTTP y tareas periódicas en el mismo proceso"]
    mig["tenant-migrator<br/>[Contenedor: Node, Prisma CLI]<br/>crea y migra los esquemas de IES"]
    db[("PostgreSQL 16<br/>[Contenedor]<br/>public + un esquema ies_* por IES")]
    files[("Volumen evidence_data<br/>[FILE_STORAGE_DIR]")]
    redis[("Redis 7<br/>[Contenedor]<br/>declarado en Compose, SIN USO en el código")]
  end
  smtp["Servidor SMTP<br/>[externo]"]

  web -->|"HTTP/JSON"| api
  api -->|"SQL: Prisma sobre pool pg compartido"| db
  api -->|"SQL: pool propio de better-auth"| db
  api -->|"lee y escribe archivos"| files
  api -->|"SMTP"| smtp
  mig -->|"DDL: prisma migrate deploy"| db
  api -.->|"solo depends_on de Compose, ninguna conexión"| redis
```
