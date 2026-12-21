# Diagrama de despliegue

> Documentado sobre `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

Vista del entorno de [`docker-compose.yml`](../../../docker-compose.yml). Detalle en [deployment.md](../../infrastructure/deployment.md).

```mermaid
flowchart LR
  client["Frontend / navegador"]
  smtp["Servidor SMTP externo (opcional)"]
  subgraph host["Host Docker"]
    subgraph net["Red backend (bridge)"]
      api["api: NestJS (etapa dev)"]
      mig["tenant-migrator: watch-tenants.ts"]
      db[("db: PostgreSQL 16 (public + ies_*)")]
      redis[("redis: Redis 7 (sin uso desde la API)")]
    end
    vol[("evidence_data")]
    pg[("pgdata")]
    rd[("redisdata")]
  end
  client -->|"HTTP APP_PORT"| api
  api -->|"SQL y migraciones public"| db
  mig -->|"DDL de esquemas IES"| db
  api --- vol
  db --- pg
  redis --- rd
  api -.->|"SMTP"| smtp
```

## Imágenes de producción

```mermaid
flowchart TD
  base["base: node 22 alpine"] --> deps["deps: npm ci"]
  deps --> dev["dev: Compose"]
  deps --> build["build: npm run build"]
  deps --> migrate["migrate: prisma migrate deploy + migrate-tenants"]
  base --> runtime["runtime: dependencias de producción"]
  build -->|"copia dist"| runtime
```
