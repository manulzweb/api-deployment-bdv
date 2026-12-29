# Arquitectura

Contenedores, módulos, capas y comunicación interna. No hay microservicios: es una sola API modular.

## Contenedores

```mermaid
flowchart LR
  web["Frontend<br/>otro repositorio"] -->|"HTTPS · JSON"| px["Proxy inverso<br/>fuera del repositorio"]
  px --> api["API<br/>NestJS · /api/v1<br/>solo peticiones"]
  wk["Worker<br/>riesgo, reportes y alertas"]
  mig["tenant-migrator<br/>crea y migra esquemas"]

  db[("PostgreSQL 16<br/>public e ies_*")]
  rc[("redis-cache<br/>lecturas frecuentes")]
  rs[("redis-security<br/>límites, intentos y cola")]
  vol[("Volúmenes<br/>evidencias y reportes")]
  smtp["Servidor SMTP"]

  api -->|"SQL · rol sin DDL"| db
  api --> rc
  api --> rs
  api --> vol
  api -->|"correo"| smtp
  api -->|"encola"| rs
  rs -->|"BullMQ"| wk
  wk --> db
  wk --> vol
  wk --> smtp
  mig -->|"DDL"| db
```

## Módulos

Los 23 módulos de `app/src/modules/`, agrupados. Una flecha indica que algún módulo del grupo importa código del otro grupo; si es doble, ocurre en los dos sentidos. **Acceso e identidad** no lleva flechas porque lo usan los demás grupos.

```mermaid
flowchart LR
  sal["<b>Reportes y control</b><br/>reports · dashboard<br/>audit · health"]
  con["<b>Condonación y archivos</b><br/>condonation-plans<br/>evidences · storage"]
  seg["<b>Beneficiarios y seguimiento</b><br/>beneficiaries · promotions<br/>academic-tracking<br/>self-reports · wellbeing"]
  rie["<b>Riesgo y alertas</b><br/>risk · alert-actions<br/>notifications"]
  cfg["<b>Configuración del programa</b><br/>ies · programs<br/>grading-models<br/>academic-periods"]
  acc["<b>Acceso e identidad</b><br/>auth · users · mail<br/>password-recovery"]

  sal --> con
  con --> seg
  con <--> cfg
  seg <--> rie
  seg --> cfg
  rie <--> cfg
  cfg ~~~ acc
```

La tabla módulo por módulo está en [dependencias entre módulos](../../module-dependencies.md).

## Capas de un módulo

```mermaid
flowchart LR
  req(["Petición"]) --> ctl["Controller<br/>ruta, permiso y Swagger"]
  ctl -->|"valida con"| sch["Schemas Zod"]
  ctl --> srv["Service<br/>reglas, alcance, transacción,<br/>bitácora y eventos"]
  srv --> dao["DAO<br/>clase abstracta"]
  srv --> prt["Puertos<br/>common/ports"]
  dao -.->|"implementado por"| pri["PrismaDao"]
  prt -.->|"implementado por"| ada["Adaptadores<br/>Redis, archivos, riesgo"]
  pri --> db[("PostgreSQL")]
  ctl -->|"responde con"| map["Mapper<br/>entidad a DTO"]
```

El controller no usa DAO ni Prisma, el service no depende de Express y `common/` no importa de `modules/`. Las reglas completas están en [`ai/instructions/AGENTS.md`](../../../../ai/instructions/AGENTS.md#4-capas-y-responsabilidades).

## Eventos, colas y workers

```mermaid
flowchart LR
  subgraph mem["Eventos en memoria · mismo proceso"]
    per["academic-periods"] -->|"periodo abierto"| tra["academic-tracking<br/>crea las fichas"]
    per -->|"periodo abierto"| not["notifications<br/>avisa los plazos"]
    per -->|"periodo o IES cerrados"| pro["promotions<br/>preevalúa"]
    ben["beneficiaries"] -->|"registro o cambio de estado"| tra
  end
  subgraph col["Pendiente en PostgreSQL"]
    trg["Triggers de cada ies_*"] --> rj[("risk_jobs")]
    exp["reports<br/>POST /report-exports"] --> re[("report_exports")]
  end
  q[["Cola BullMQ<br/>redis-security<br/>prioridad y reintentos"]]
  subgraph wrk["Proceso worker"]
    rw["RiskWorker<br/>busca cada 5 s"]
    ew["ReportExportWorker<br/>al pedirlo; revisa cada 60 s"]
    sw["AlertSweep<br/>detecta cada 15 min<br/>avisa cada 60 s"]
  end

  exp --> q
  rj --> q
  re --> q
  q --> rw
  q --> ew
  q -->|"programadas"| sw
  rw -->|"evaluación y alerta"| ten[("ies_*")]
  ten --> sw
  ew -->|"Excel"| vol[("report_data")]
  ew --> smtp["SMTP"]
  sw --> smtp
```

- Un evento en memoria se pierde si el proceso cae antes de atenderlo. Si falla un suscriptor, el error queda en el log.
- PostgreSQL guarda lo pendiente y Redis decide cuándo y en qué orden se hace. Si Redis pierde la cola, el worker la reconstruye. Riesgo y reportes toman además cada trabajo con un arriendo en PostgreSQL.
- Se publican sin ningún suscriptor `tracking-record.updated`, `tracking-record.status-changed`, `self-report.submitted`, `wellbeing.indicator.changed` y `grading-model.assigned`.
