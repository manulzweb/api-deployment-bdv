# C4 nivel 3: componentes de la API

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Explicación en [components.md](../../architecture/components.md). Las flechas entre dominios resumen dependencias de código; el detalle por módulo está en [module-dependencies.md](module-dependencies.md).

## Recorrido de una petición

```mermaid
flowchart TB
  client["Frontend"] --> mw["Middleware Express<br/>Helmet, CORS, cookies, CSRF"]
  mw -->|"/api/auth/*"| ba["better-auth<br/>(no pasa por guards ni interceptores de Nest)"]
  mw -->|"resto"| guards["Guards globales<br/>autenticación, autorización, rate limiting"]
  guards --> inter["Interceptores y pipes<br/>AuditInterceptor, Location, validación Zod"]
  inter --> ctl["Controllers"]
  ctl --> svc["Services + ScopeService"]
  svc --> ports["Puertos (common/ports)"]
  svc --> dao["DAO (clase abstracta)"]
  dao --> prisma["PrismaService / TenantPrismaService"]
  ports --> adapters["Adaptadores<br/>bus en proceso, disco local, RiskEngine, transacciones"]
  prisma --> db[("PostgreSQL")]
```

## Dominios

```mermaid
flowchart LR
  subgraph iam["Identidad y acceso"]
    iamC["auth, users, password-recovery, audit, mail"]
  end
  subgraph inst["Instituciones"]
    instC["ies, programs, academic-periods"]
  end
  subgraph ben["Beneficiarios"]
    benC["beneficiaries"]
  end
  subgraph trk["Seguimiento académico"]
    trkC["academic-tracking"]
  end
  subgraph grp["Calificación y promoción"]
    grpC["grading-models, promotions"]
  end
  subgraph sts["Acompañamiento estudiantil"]
    stsC["self-reports, wellbeing"]
  end
  subgraph con["Condonación"]
    conC["condonation-plans, evidences, storage"]
  end
  subgraph mon["Monitoreo"]
    monC["risk, alert-actions, notifications, dashboard, reports"]
  end

  inst --> grp
  grp --> inst
  inst --> con
  ben --> inst
  ben --> iam
  iam --> inst
  trk --> inst
  trk --> grp
  trk --> mon
  grp --> trk
  grp --> ben
  grp --> sts
  grp --> mon
  sts --> inst
  sts --> ben
  sts --> trk
  sts --> mon
  con --> inst
  con --> ben
  mon --> inst
  mon --> sts
  mon --> iam
```

`inst --> con` representa que `ies` usa el almacén de archivos (`storage`).
