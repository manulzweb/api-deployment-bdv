# Motor de cálculo de riesgo

> Ingeniería inversa · rama `feature/mvp-pendientes` · commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`

## Identificación

- Casos de uso: [UC-140](../../use-cases/monitoring/UC-140-calculate-risk-automatically.md)
- Nombre: Motor de cálculo de riesgo
- Dominio: monitoring (risk)
- Estado: Implementado

## Objetivo

Calcular el semáforo de riesgo (cuatro dimensiones y un general) de cada beneficiario por periodo, y mantener la alerta asociada. No expone endpoints: lo disparan escrituras, disparadores de PostgreSQL y un worker.

## Actores

Sistema: `RiskWorker`, `RiskEngine`, disparadores SQL y los módulos que evalúan en línea (seguimiento académico, autorreportes, promociones).

## Precondiciones

La IES tiene esquema; existen las vistas `public.v_*`; el periodo está abierto para la IES (o es un cálculo final o de promoción); el beneficiario está en el índice público.

## Disparador

- Escritura en fuentes del inquilino: el disparador `bdv_enqueue_risk` encola en `public.risk_jobs` (`self_reports`, `subject_records`, `wellbeing_indicators`, `english_records`, `interviews`, `condonation_plans`, `plan_activities`, `activity_executions`, `evidences`, alta de `tracking_records`) ([`20261220120000_risk_sources/migration.sql:38`](../../../app/prisma/tenant/migrations/20261220120000_risk_sources/migration.sql#L38)).
- Cierre de periodo o de IES-periodo: `bdv_queue_period_risk` encola trabajos `is_final` ([`20261220120000_risk_engine/migration.sql:49`](../../../app/prisma/migrations/20261220120000_risk_engine/migration.sql#L49)).
- Cambio de política: [`prisma-policy.dao.ts:41`](../../../app/src/modules/risk/dao/prisma-policy.dao.ts#L41).
- En línea, dentro de la transacción de origen: notas y métricas ([`tracking-context.service.ts:179`](../../../app/src/modules/academic-tracking/services/tracking-context.service.ts#L179)), autorreporte ([`self-reports.module.ts:68`](../../../app/src/modules/self-reports/self-reports.module.ts#L68)), promoción ([`promotions.module.ts:42`](../../../app/src/modules/promotions/promotions.module.ts#L42)).

## Ruta feliz

1. Cada 5 s, si no hay otra pasada en curso, `RiskWorker` llama a `drain` ([`risk-worker.service.ts:22`](../../../app/src/modules/risk/services/risk-worker.service.ts#L22)).
2. `pending` toma hasta 25 trabajos disponibles y no aparcados con `FOR UPDATE SKIP LOCKED`, y los arrienda moviendo `available_at` ([`prisma-risk.dao.ts:361`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L361)).
3. `process` lee el estado del beneficiario; solo sigue `ACTIVE` y `SUSPENDED` (incluye congelados) ([`risk-engine.service.ts:128`](../../../app/src/modules/risk/services/risk-engine.service.ts#L128)).
4. En una transacción del inquilino, `load` toma un bloqueo consultivo por IES y beneficiario y comprueba que el periodo admita cálculo ([`prisma-risk.dao.ts:213`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L213)).
5. `readSources` reúne ficha, políticas, reglas, escala, último autorreporte, última promoción, número de entrevistas y planes ([`risk-sources.ts:131`](../../../app/src/modules/risk/dao/risk-sources.ts#L131)). Una regla de BD inválida se ignora con un aviso ([`risk-sources.ts:109`](../../../app/src/modules/risk/dao/risk-sources.ts#L109)).
6. `collectSignals` convierte las fuentes en indicadores numéricos ([`collect-signals.ts:143`](../../../app/src/modules/risk/rules/collect-signals.ts#L143)).
7. `calculateRisk` resuelve reglas, calcula dimensiones, general y tendencia ([`calculate-risk.ts:189`](../../../app/src/modules/risk/rules/calculate-risk.ts#L189)).
8. Si hay cambios se insertan 5 filas en `risk_assessments` y se sincroniza la alerta ([`risk-engine.service.ts:142`](../../../app/src/modules/risk/services/risk-engine.service.ts#L142); ver [alertas](alerts.md)).
9. `finish` borra el trabajo si la revisión no cambió, en la misma transacción ([`prisma-risk.dao.ts:380`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L380)).

## Flujos alternativos

- Beneficiario no seguido: el trabajo se borra sin calcular ([`risk-engine.service.ts:132`](../../../app/src/modules/risk/services/risk-engine.service.ts#L132)).
- Periodo cerrado sin `is_final`: `load` devuelve `null`; el trabajo se borra.
- Cálculo de promoción: `recalculateClosed` incluye periodos cerrados ([`risk-engine.service.ts:117`](../../../app/src/modules/risk/services/risk-engine.service.ts#L117)).
- Resultado idéntico: no se inserta nada ([`risk-engine.service.ts:68`](../../../app/src/modules/risk/services/risk-engine.service.ts#L68)).
- Llegó una revisión nueva mientras se calculaba: `finish` no borra y el trabajo se vuelve a procesar.

## Flujos de excepción

| Condición                             | Efecto                                                                                                                          | Origen                                                                                           |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Error al procesar un trabajo          | Se revierte, `attempts+1`, `last_error`; aviso `Risk job <rev> failed, attempt n of 5: ...`; al 5.º, `failed_at` y log de error | [`risk-worker.service.ts:49`](../../../app/src/modules/risk/services/risk-worker.service.ts#L49) |
| La revisión fue reemplazada           | Aviso `Risk job <rev> was superseded: ...`                                                                                      | [`risk-worker.service.ts:51`](../../../app/src/modules/risk/services/risk-worker.service.ts#L51) |
| Cola inaccesible                      | Log `Risk queue unavailable: ...`; se reintenta en la siguiente pasada                                                          | [`risk-worker.service.ts:27`](../../../app/src/modules/risk/services/risk-worker.service.ts#L27) |
| La caída del proceso no suma intentos | El arrendamiento vence y se retoma (ver F-MON-013)                                                                              | [`prisma-risk.dao.ts:366`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L366)            |

## Postcondiciones

Filas nuevas de evaluación (historial inmutable desde esta capa), alerta sincronizada y trabajo eliminado, reprogramado o aparcado.

## Contrato de API

No aplica: no tiene endpoints propios. Ver [consulta y recálculo](risk-assessments.md).

## Reglas de negocio

| ID         | Regla                                                                                                                                                                                                             | Código                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| BR-MON-001 | El nivel de cada dimensión es el peor nivel entre sus indicadores disponibles que tengan reglas; sin datos es `NO_DATA` sin puntaje.                                                                              | [`calculate-risk.ts:85`](../../../app/src/modules/risk/rules/calculate-risk.ts#L85)                |
| BR-MON-002 | Un indicador con reglas en el que ninguna se cumple queda en `MINIMAL`.                                                                                                                                           | [`calculate-risk.ts:80`](../../../app/src/modules/risk/rules/calculate-risk.ts#L80)                |
| BR-MON-003 | Precedencia de reglas por indicador: base < globales en BD < política global < versión del modelo < política de la IES. Cada capa reemplaza la banda completa del indicador que declara.                          | [`risk-engine.service.ts:38`](../../../app/src/modules/risk/services/risk-engine.service.ts#L38)   |
| BR-MON-004 | La política aplicada (modo y pesos) es la de la IES, si no la global, si no la inicial (`WORST`, 25/25/25/25).                                                                                                    | [`risk-engine.service.ts:56`](../../../app/src/modules/risk/services/risk-engine.service.ts#L56)   |
| BR-MON-005 | El nivel general excluye dimensiones sin datos o con peso 0. En `WORST` toma el peor. En `WEIGHTED` promedia puntajes (0, 33.33, 66.67, 100) y usa las reglas `OVERALL/score` si existen, o el nivel más cercano. | [`calculate-risk.ts:111`](../../../app/src/modules/risk/rules/calculate-risk.ts#L111)              |
| BR-MON-006 | Observaciones críticas (autorreporte `ON_ALERT`, no promovido) generan alerta sin importar el nivel general.                                                                                                      | [`collect-signals.ts:61`](../../../app/src/modules/risk/rules/collect-signals.ts#L61)              |
| BR-MON-007 | La tendencia compara contra el corte anterior del mismo periodo o un periodo anterior, ignorando `NO_DATA`.                                                                                                       | [`risk-engine.service.ts:47`](../../../app/src/modules/risk/services/risk-engine.service.ts#L47)   |
| BR-MON-008 | Si nivel, puntaje y reglas aplicadas no cambian, no se insertan filas nuevas ni se sincroniza la alerta.                                                                                                          | [`risk-engine.service.ts:68`](../../../app/src/modules/risk/services/risk-engine.service.ts#L68)   |
| BR-MON-009 | La ausencia de datos no cuenta como recuperación: con general `NO_DATA` y sin críticas no se toca la alerta.                                                                                                      | [`risk-engine.service.ts:148`](../../../app/src/modules/risk/services/risk-engine.service.ts#L148) |
| BR-MON-010 | Solo se sigue el riesgo de beneficiarios `ACTIVE` o `SUSPENDED` (con cualquier causa); el trabajo de los demás se descarta.                                                                                       | [`risk-defaults.ts:11`](../../../app/src/modules/risk/rules/risk-defaults.ts#L11)                  |
| BR-MON-011 | Solo se calcula en periodos `OPEN` no cerrados para la IES, salvo trabajo final (`is_final`) o cálculo de promoción.                                                                                              | [`prisma-risk.dao.ts:213`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L213)              |
| BR-MON-012 | Un trabajo fallido se reintenta con espera `min(60*2^intentos, 3600)` s y se aparca tras 5 fallos.                                                                                                                | [`prisma-risk.dao.ts:361`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L361)              |
| BR-MON-013 | Al motor no entra texto libre, respuestas, observaciones médicas ni documentos.                                                                                                                                   | [`collect-signals.ts:142`](../../../app/src/modules/risk/rules/collect-signals.ts#L142)            |

## Componentes involucrados

- [`risk-worker.service.ts`](../../../app/src/modules/risk/services/risk-worker.service.ts), [`risk-engine.service.ts`](../../../app/src/modules/risk/services/risk-engine.service.ts)
- [`calculate-risk.ts`](../../../app/src/modules/risk/rules/calculate-risk.ts), [`collect-signals.ts`](../../../app/src/modules/risk/rules/collect-signals.ts), [`risk-defaults.ts`](../../../app/src/modules/risk/rules/risk-defaults.ts)
- [`prisma-risk.dao.ts`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts), [`risk-sources.ts`](../../../app/src/modules/risk/dao/risk-sources.ts)
- Puertos `RiskEvaluator`, `PromotionRiskEvaluator`, `StudentRiskRefresher`; `PrismaRiskDao` es la única implementación registrada ([`risk.module.ts:22`](../../../app/src/modules/risk/risk.module.ts#L22)).

Indicadores por dimensión ([`risk-policy.schema.ts:9`](../../../app/src/modules/risk/schemas/risk-policy.schema.ts#L9)) y bandas base ([`risk-defaults.ts:72`](../../../app/src/modules/risk/rules/risk-defaults.ts#L72), marcadas como provisionales en el código):

| Dimensión    | Indicador: banda base (HIGH / MODERATE / LOW)                                                                                                                                                                                                                                      |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ACADEMIC     | `normalized_grade` <64/<76/<90 · `attendance_pct` <60/<80/<90 · `pass_rate` <60/<80/<100 · `failed_subjects` >=2/>=1 · `english_passed` =0 MODERATE · `failed` =1 HIGH · `at_risk` =1 MODERATE · `not_promoted` =1 HIGH · `grade`, `estimated_grade`, `final_grade` sin banda base |
| WELLBEING    | `self_report` >=3/>=2/>=1 · `interviews` MODERATE >=3, LOW >=1 · `wellbeing` <2/<3/<4 · `physical_health`, `emotional_social` sin banda base                                                                                                                                       |
| LIFE_PROJECT | `life_project` <2/<3/<4 · `goals_motivation`, `action_plan` sin banda base                                                                                                                                                                                                         |
| CONDONATION  | `plan_status` >=3/>=2/>=1 · `rejections` >=2 HIGH, >=1 MODERATE · `hours_pct` <50/<75/<100 · `approved_evidence` =0 MODERATE                                                                                                                                                       |

## Seguridad

Proceso interno sin autenticación de usuario. El nombre de esquema interpolado en SQL proviene de `TenantPrismaService` ([`prisma-risk.dao.ts:51`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L51)); el resto de valores van parametrizados. No se audita el cálculo automático; el historial de evaluaciones y alertas es la traza. Riesgo: un trabajo aparcado no se reactiva al cambiar la política (F-MON-001).

## Persistencia

| Tabla                                                                                                                                                            | Uso                                                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `public.risk_jobs`                                                                                                                                               | Cola: PK `(ies_id, beneficiary_id, period_id)`, `revision`, `is_final`, `available_at`, `attempts`, `last_error`, `failed_at` |
| `public.risk_policies`, `public.risk_rules`, `public.grading_model_versions`, `public.academic_periods`, `public.period_ies_configs`, `public.beneficiary_index` | Lectura                                                                                                                       |
| `<ies>.tracking_records` y fuentes relacionadas                                                                                                                  | Lectura                                                                                                                       |
| `<ies>.risk_assessments`                                                                                                                                         | Inserción                                                                                                                     |
| `<ies>.alerts`, `<ies>.alert_history`                                                                                                                            | Sincronización                                                                                                                |

Concurrencia: `SKIP LOCKED` entre instancias, `pg_advisory_xact_lock` por beneficiario, `FOR SHARE` sobre el periodo y borrado condicionado a `revision`.

## Diagramas

### Casos de uso

```mermaid
flowchart LR
  A0(["Sistema"])
  UC140["UC-140 Calcular riesgo automáticamente"]
  A0 --> UC140
```

### Secuencia de la ruta feliz

```mermaid
sequenceDiagram
  participant W as RiskWorker
  participant E as RiskEngine
  participant D as PrismaRiskDao
  participant DB as PostgreSQL
  W->>D: pending()
  D->>DB: UPDATE risk_jobs con SKIP LOCKED
  W->>E: process(job)
  E->>D: statusOf
  E->>D: load en transaccion del inquilino
  D->>DB: bloqueo y lectura de fuentes
  E->>E: calculateRisk
  E->>D: append y syncAlert
  E->>D: finish
  D->>DB: DELETE condicionado a revision
```

### Actividad

```mermaid
flowchart TD
  A["Trabajo arrendado"] --> B{"Estado seguido?"}
  B -- "No" --> Z["Borrar trabajo"]
  B -- "Si" --> C{"Periodo admite cálculo?"}
  C -- "No" --> Z
  C -- "Si" --> D["Leer fuentes y calcular"]
  D --> E{"Cambió algo?"}
  E -- "No" --> Z
  E -- "Si" --> F["Insertar 5 evaluaciones"]
  F --> G{"General con datos o razón crítica?"}
  G -- "Si" --> H["Sincronizar alerta"]
  G -- "No" --> Z
  H --> Z
  D -. "error" .-> X["attempts+1, aparcar al 5"]
```

### Estados

```mermaid
stateDiagram-v2
  [*] --> Encolado
  Encolado --> Arrendado: pending
  Arrendado --> [*]: finish
  Arrendado --> Encolado: fallo o revision nueva
  Arrendado --> Aparcado: quinto fallo
  Aparcado --> Encolado: nueva escritura o cierre
```

## Pruebas

Existentes: [`calculate-risk.spec.ts`](../../../app/src/modules/risk/rules/calculate-risk.spec.ts) (bandas, operadores, pesos, tendencia), [`collect-signals.spec.ts`](../../../app/src/modules/risk/rules/collect-signals.spec.ts) (mapeo de señales), [`risk-engine.service.spec.ts`](../../../app/src/modules/risk/services/risk-engine.service.spec.ts) (precedencia, idempotencia, fallos, críticas), [`academic-tracking.integration-spec.ts:803`](../../../app/test/academic-tracking.integration-spec.ts#L803) (aparcado y espera creciente).

No cubierto: revisión reemplazada durante el cálculo, dos workers simultáneos, caída con arrendamiento vencido, reactivación de trabajos aparcados al cambiar política. Recomendado: integración de `PrismaPolicyDao.enqueue` sobre un trabajo con `failed_at`.

## Trazabilidad

| Comportamiento       | Archivo                                                                                          | Clase o función         | Evidencia              |
| -------------------- | ------------------------------------------------------------------------------------------------ | ----------------------- | ---------------------- |
| Cola y arrendamiento | [`prisma-risk.dao.ts:361`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L361)            | `PrismaRiskDao.pending` | UPDATE con SKIP LOCKED |
| Cálculo              | [`calculate-risk.ts:189`](../../../app/src/modules/risk/rules/calculate-risk.ts#L189)            | `calculateRisk`         | pruebas unitarias      |
| Idempotencia         | [`risk-engine.service.ts:63`](../../../app/src/modules/risk/services/risk-engine.service.ts#L63) | `snapshot`              | isDeepStrictEqual      |
| Aparcado             | [`prisma-risk.dao.ts:371`](../../../app/src/modules/risk/dao/prisma-risk.dao.ts#L371)            | `PrismaRiskDao.fail`    | failed_at al 5.º       |
