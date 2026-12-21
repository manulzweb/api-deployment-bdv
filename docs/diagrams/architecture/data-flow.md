# Flujos de datos

> Rama documentada: `feature/mvp-pendientes` · Commit: `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

Cuatro flujos que cruzan módulos. Los flujos por caso de uso están en `docs/features/`.

## Autenticación y aislamiento por IES

```mermaid
flowchart LR
  c["Cliente"] -->|"POST /api/v1/auth/login"| ba["better-auth"]
  ba -->|"cookie de sesión"| c
  c -->|"POST /api/v1/auth/refresh"| ba
  ba -->|"JWT EdDSA 10 min: sub, sid"| c
  c -->|"Bearer JWT"| v["JwtSignatureProvider"]
  v --> u["AuthenticatedUserService<br/>sesión y usuario en public"]
  u -->|"rol, permisos, alcance"| s["Service + ScopeService"]
  s -->|"iesId"| t["TenantPrismaService"]
  t -->|"schema_name desde public.ies"| sch[("esquema ies_*")]
```

## Apertura y cierre de periodo (bus de eventos en memoria)

```mermaid
flowchart LR
  life["PeriodLifecycleService"] -->|"academic-period.opened"| bus(("EventPublisher"))
  life -->|"academic-period.closed"| bus
  pies["PeriodIesService"] -->|"period-ies.closed"| bus
  bus -->|"opened, sin await"| trk["TrackingEventsListener<br/>crea fichas por IES"]
  bus -->|"opened, sin await"| dl["PeriodDeadlineNotifier<br/>correos de plazos"]
  bus -->|"closed, ies.closed, sin await"| pro["PromotionEventsListener<br/>preevaluaciones"]
```

Se publican sin ningún suscriptor: `tracking-record.updated`, `tracking-record.status-changed`, `self-report.submitted`, `wellbeing.indicator.changed` y `grading-model.assigned`.

## Riesgo y alertas

```mermaid
flowchart LR
  src["Escrituras de fichas, autorreportes, promociones"] -->|"puertos, misma transacción"| eng["RiskEngine"]
  trg["Triggers SQL y cambio de política"] --> jobs[("public.risk_jobs")]
  w["RiskWorker cada 5 s"] -->|"FOR UPDATE SKIP LOCKED"| jobs
  w --> eng
  eng --> ra[("risk_assessments y alerts del esquema de la IES")]
  sweep["AlertSweep<br/>detección 15 min, avisos 60 s"] --> ra
  sweep -->|"correo"| smtp["SMTP"]
```

## Exportación de reportes

```mermaid
flowchart LR
  u["Usuario"] -->|"solicita"| req["ReportExportRequestService"]
  req --> q[("public.report_exports PENDING")]
  w["ReportExportWorker cada 5 s"] -->|"toma con lease de 15 min"| q
  w --> run["ReportExportRunner<br/>transacción REPEATABLE READ"]
  run -->|"lee vistas public.v_*"| v[("esquemas de IES")]
  run -->|"guarda el archivo y audita"| q
  w -->|"correo listo o fallido"| smtp["SMTP"]
  u -->|"descarga, 24 h"| q
```
