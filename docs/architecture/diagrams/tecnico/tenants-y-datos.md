# Tenants y datos

Cada institución (IES) tiene su propio esquema de PostgreSQL ([ADR-004](../../adr/ADR-004-one-schema-per-ies.md)).

## Creación de una IES

```mermaid
sequenceDiagram
  autonumber
  actor A as Administrador
  participant API as API (rol sin DDL)
  participant P as public
  participant V as Volumen de evidencias
  participant M as tenant-migrator
  participant T as ies_nueva

  A->>API: POST /api/v1/ies
  API->>P: guarda la IES en DRAFT con su schema_name
  API->>P: guarda la bitácora
  API->>V: crea la carpeta de la IES (NIT)
  API-->>A: 201
  Note over API,V: Una sola transacción: si falla la carpeta, no se registra la IES

  loop cada 10 s (TENANT_WATCH_INTERVAL_SECONDS)
    M->>P: ¿hay esquemas con migraciones pendientes?
  end
  M->>T: crea el esquema y aplica sus migraciones
  M->>P: añade la IES a las vistas consolidadas
  Note over API,T: Hasta que termina, la API no puede registrar beneficiarios en esa IES
```

## Migraciones

```mermaid
flowchart TB
  ini(["Arranque o despliegue"]) --> pub["1. prisma migrate deploy<br/>esquema public"]
  pub --> lee["2. migrate-tenants.ts<br/>lee schema_name de public.ies"]
  lee --> pen{"¿Alguna IES tiene<br/>migraciones pendientes?"}
  pen -->|"sí"| drop["Saca esas IES de las vistas public.v_*"]
  drop --> mig["Migra una IES tras otra.<br/>Si una falla, sigue con las demás"]
  mig --> vis["Completa las vistas,<br/>sin las IES que fallaron"]
  pen -->|"no"| rol
  vis --> err{"¿Falló alguna?"}
  err -->|"sí"| mal["Termina con error.<br/>tenant-migrator reintenta"]
  err -->|"no"| rol["3. grant-app-role.ts<br/>la API queda sin DDL"]
  rol --> api(["Arranca la API"])
```

- Este orden es el de `deploy/compose/docker-compose.dev.yml`. En producción los pasos 1 a 3 los debe ejecutar el despliegue.
- Una IES que migra o falla no aparece en las vistas consolidadas. Si migran todas a la vez, las vistas no existen hasta el final y las consultas que las leen fallan.
- Una migración interrumpida queda marcada como fallida en Prisma (P3009) y hay que resolverla a mano.

## Entidades principales

```mermaid
erDiagram
  IES ||--o{ PROGRAM : ofrece
  IES ||--o{ USER : "tiene operadores"
  IES ||--o{ PERIOD_IES_CONFIG : "plazos y cierre"
  ACADEMIC_PERIOD ||--o{ PERIOD_IES_CONFIG : configura
  GRADING_MODEL ||--o{ GRADING_MODEL_VERSION : versiona
  GRADING_MODEL_VERSION ||--o{ IES_GRADING_MODEL : "se asigna"
  IES ||--o{ IES_GRADING_MODEL : usa
  IES ||--o{ BENEFICIARY_INDEX : ubica
  BENEFICIARY_INDEX ||--o| USER : "cuenta del estudiante"

  BENEFICIARY_INDEX ||..|| BENEFICIARY : "apunta a (lógica)"
  PROGRAM ||--o{ BENEFICIARY : inscribe
  BENEFICIARY ||--o{ TRACKING_RECORD : "ficha por periodo"
  TRACKING_RECORD ||--o{ CUTOFF_GRADE : notas
  TRACKING_RECORD ||--o{ WELLBEING_INDICATOR : bienestar
  BENEFICIARY ||--o{ SELF_REPORT : responde
  BENEFICIARY ||--o{ PROMOTION : resultado
  BENEFICIARY ||--o{ RISK_ASSESSMENT : riesgo
  BENEFICIARY ||--o{ ALERT : alerta
  BENEFICIARY ||--o{ CONDONATION_PLAN : propone
  CONDONATION_PLAN ||--o{ PLAN_ACTIVITY : contiene
  BENEFICIARY ||--o{ EVIDENCE : soporta
  BENEFICIARY ||--o{ CONDONATION_CLOSURE : certifica
```

| Esquema  | Entidades                                                                                                                                            |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public` | `IES`, `PROGRAM`, `USER`, `ACADEMIC_PERIOD`, `PERIOD_IES_CONFIG`, `GRADING_MODEL`, `GRADING_MODEL_VERSION`, `IES_GRADING_MODEL`, `BENEFICIARY_INDEX` |
| `ies_*`  | `BENEFICIARY` y todo lo que cuelga de él                                                                                                             |

Es un resumen. Todas las tablas están en [entidades](../../../database/entities.md) y en los `schema.prisma`.
