# Modelo de datos

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Motor y acceso

- PostgreSQL. Las pruebas de integración y `docker-compose.yml` usan la imagen `postgres:16-alpine`. El índice `NULLS NOT DISTINCT` exige PostgreSQL 15 o posterior.
- Cliente público: [`PrismaService`](../../app/src/database/prisma.service.ts). Clientes por IES: [`TenantPrismaService`](../../app/src/database/tenant-prisma.service.ts).
- Un solo pool para todos los clientes Prisma ([`database-pool.ts`](../../app/src/database/database-pool.ts#L15)): `max` = `DB_POOL_MAX` o 10, espera de conexión 5 s, `idleTimeoutMillis` 30 s, `statement_timeout` 15 s. better-auth usa un pool aparte (`AUTH_DB_POOL_MAX`, [`better-auth.config.ts`](../../app/src/modules/auth/config/better-auth.config.ts#L41)).

## Multi-tenancy: un esquema por IES

```mermaid
flowchart LR
    API["API NestJS"] --> PUB["PrismaService (public)"]
    API --> TEN["TenantPrismaService.forIes(iesId)"]
    TEN -->|"lee schema_name"| IES["public.ies"]
    TEN --> S1["ies_a.*"]
    TEN --> S2["ies_b.*"]
    JOB["scripts/migrate-tenants.ts"] -->|"prisma migrate deploy"| S1
    JOB --> S2
    JOB -->|"bdv_refresh_consolidated_views()"| V["public.v_*"]
    S1 --> V
    S2 --> V
```

- Al crear una IES, la API guarda `schema_name` = `ies_<slug>_<6 hex>` ([`ies-schema-name.ts`](../../app/src/modules/ies/rules/ies-schema-name.ts)) pero no ejecuta DDL. El job crea el esquema. Hasta que termina su primera migración, `forIes` lanza `IesSchemaNotFoundError` ([líneas 58-62](../../app/src/database/tenant-prisma.service.ts#L58)).
- El nombre sale de `public.ies`, nunca de la petición, y se valida contra `^ies_[a-z0-9_]{2,40}$` en el CHECK `ies_schema_name_check`, en `TenantPrismaService` y en `migrate-tenants.ts`. Esa validación respalda su interpolación en SQL crudo (`Prisma.raw`).
- Hay un cliente Prisma cacheado por esquema, todos sobre el mismo pool. La caché `iesId -> schema_name` no se invalida (el nombre se fija una vez).
- El SQL crudo no se califica solo: debe nombrar el esquema. Las funciones de trigger de inquilino usan `SET search_path FROM CURRENT`; las que viven en `public` califican sus tablas.
- Las tablas de inquilino no llevan `ies_id`; las vistas consolidadas lo añaden.
- `public.beneficiary_index` es el directorio global: garantiza documento único entre IES y resuelve la IES de un beneficiario.
- No se halló ninguna operación que borre un esquema de IES.

El aislamiento entre IES es **solo de aplicación** (elección del cliente y `ScopeService`): las migraciones no crean roles, `GRANT` ni políticas RLS.

## Relaciones entre esquemas

Hay FK reales desde cada esquema de IES hacia `public` (`programs`, `user`, `academic_periods`, `grading_model_versions`, `grading_model_components`, `self_report_forms`, `self_report_questions`, `self_report_options`, `activity_catalog`). Están en el SQL y no en `schema.prisma`, por lo que Prisma no las conoce como relaciones. No existe ninguna FK real de `public` hacia un esquema de IES.

## Referencias lógicas sin FK

| Columna                                                               | Apunta a                                                       | Quién la mantiene                      |
| --------------------------------------------------------------------- | -------------------------------------------------------------- | -------------------------------------- |
| `public.beneficiary_index.beneficiary_id`                             | `ies_*.beneficiaries.id`                                       | Trigger `trg_beneficiaries_sync_index` |
| `public.ies.schema_name`                                              | esquema PostgreSQL                                             | API (valor) y job (esquema)            |
| `public.audit_logs.user_id` / `ies_id` / `student_id` / `entity_id`   | usuario (o `system`), IES, beneficiario, entidad               | Escritores de bitácora                 |
| `public.risk_jobs.ies_id` / `beneficiary_id` / `period_id`            | IES, beneficiario, periodo                                     | Triggers y DAO de riesgo               |
| `public.verification.value`                                           | `user.id` (tokens de reset/invitación)                         | better-auth                            |
| `ies_*.alerts.period_id`                                              | `public.academic_periods`                                      | Motor de riesgo y barrido de alertas   |
| `ies_*.alert_actions.assignee_id` / `created_by_id`                   | `public.user`                                                  | DAO de acciones                        |
| `ies_*.self_report_reminders.period_id`                               | `public.academic_periods`                                      | Notificaciones                         |
| `ies_*.self_reports.window_name`, `self_report_reminders.window_name` | nombre dentro de `academic_periods.self_report_windows` (JSON) | Aplicación                             |
| `ies_*.evidences.file_path`                                           | objeto en el almacenamiento                                    | Módulo de evidencias                   |

Convenciones de identidad sin FK: la tarea de plan de mejora usa el mismo id que su alerta (`tasks.id = alerts.id`, [`improvement.dao.ts`](../../app/src/modules/promotions/dao/improvement.dao.ts#L39)) y el historial de estado de condonación usa el id del plan ([`closure.dao.ts`](../../app/src/modules/condonation-plans/dao/closure.dao.ts#L44)).

## Restricciones relevantes

El detalle por tabla está en el [diccionario](data-dictionary.md). Reglas de negocio que Prisma no puede declarar:

- `ies_tax_id_lower_key`: NIT único sin distinguir mayúsculas.
- `ies_grading_models_ies_id_program_id_from_period_id_key` `NULLS NOT DISTINCT`: una sola asignación "todos los programas" por IES y periodo.
- `report_exports_active`: una sola exportación `PENDING`/`RUNNING` por usuario.
- `alerts_open_cause_key`: una sola alerta `OPEN` por beneficiario, tipo y periodo (no cubre `period_id` NULL).
- `user_role_scope_check`: ADMIN/SUPERVISOR sin IES ni ficha; IES_OPERATOR con IES y sin ficha; STUDENT con ficha.
- `condonation_plans_approval_check` y `condonation_plans_traffic_light_check`: aprobación y semáforo coherentes con el estado.
- `self_report_answers_question_option_fkey`: FK compuesta que impide una opción de otra pregunta.
- Varias CHECK y FK se declaran `NOT VALID`: no revisan filas previas.

## Triggers y funciones

| Trigger (tabla)                                                                                       | Función                                 | Momento                                                | Efecto                                                                                               |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `trg_audit_logs_append_only_row`, `trg_audit_logs_append_only_statement`                              | `bdv_audit_logs_append_only`            | BEFORE UPDATE/DELETE, TRUNCATE                         | Rechaza todo cambio                                                                                  |
| `trg_grading_model_versions_locked`                                                                   | `bdv_grading_model_version_locked`      | BEFORE UPDATE/DELETE                                   | Solo DRAFT es editable; PUBLISHED solo puede archivarse; ARCHIVED inmutable                          |
| `trg_grading_model_components_locked`, `trg_cutoff_configs_locked`, `trg_single_grade_configs_locked` | `bdv_grading_model_parts_locked`        | BEFORE INSERT/UPDATE/DELETE                            | Configuración y componentes congelados fuera de DRAFT                                                |
| `trg_grading_models_type_locked`                                                                      | `bdv_grading_model_type_locked`         | BEFORE UPDATE si cambia `model_type`                   | Prohíbe cambiar el tipo con versiones no DRAFT                                                       |
| `trg_grading_model_versions_publishable_insert`, `trg_grading_model_versions_publishable_update`      | `bdv_grading_model_version_publishable` | BEFORE                                                 | Exige configuración, número exacto de componentes y pesos que sumen 100                              |
| `trg_ies_grading_models_valid`                                                                        | `bdv_ies_grading_model_valid`           | BEFORE INSERT/UPDATE                                   | Versión publicada y programa de la IES                                                               |
| `period_deadline_check` (`academic_periods`)                                                          | `check_period_deadline`                 | BEFORE INSERT o UPDATE de `end_date`, `grade_deadline` | `grade_deadline > end_date` (error 23514)                                                            |
| `trg_final_period_risk`, `trg_final_ies_risk`                                                         | `bdv_queue_period_risk`                 | AFTER                                                  | Encola el cálculo final de riesgo al cerrar un periodo                                               |
| `trg_beneficiaries_sync_index` (IES)                                                                  | `public.bdv_sync_beneficiary_index`     | AFTER INSERT/DELETE/UPDATE de `id`, `document_number`  | Mantiene `beneficiary_index`                                                                         |
| `trg_beneficiaries_valid` (IES)                                                                       | `bdv_beneficiary_valid`                 | BEFORE INSERT/UPDATE de `program_id`                   | Programa de la IES                                                                                   |
| `trg_tracking_records_valid` (IES)                                                                    | `bdv_tracking_record_valid`             | BEFORE INSERT/UPDATE/DELETE                            | Periodo no cerrado, modelo asignado, escala, ficha cerrada inmutable, sin notas pendientes al cerrar |
| `trg_cutoff_grades_valid` (IES)                                                                       | `bdv_cutoff_grade_valid`                | BEFORE INSERT/UPDATE/DELETE                            | Nota enviada bloqueada salvo reapertura con motivo nuevo; orden de cortes; avance creciente; escala  |
| `trg_subject_records_valid`, `trg_english_records_valid`, `trg_wellbeing_indicators_valid`            | `bdv_tracking_detail_valid`             | BEFORE INSERT/UPDATE/DELETE                            | Se congelan con la ficha y el periodo                                                                |
| `trg_risk_source` (9 tablas), `trg_risk_sheet` (`tracking_records`)                                   | `bdv_enqueue_risk`                      | AFTER                                                  | Encola recálculo en `risk_jobs`                                                                      |

Funciones auxiliares: `bdv_ies_of_schema`, `bdv_assert_period_not_closed`, `bdv_assert_program_of_ies`, `bdv_assert_grade_in_scale`, `bdv_refresh_consolidated_views`.

Los errores `P0001` y `23514` se convierten en 409 donde el código envuelve la escritura con [`conflictOnDatabaseRule`](../../app/src/database/database-rule-conflict.ts) (seguimiento y promociones); no se halló esa traducción en otros módulos.

## Vistas consolidadas

`bdv_refresh_consolidated_views()` (versión vigente en [`20261221190000_alert_action_views`](../../app/prisma/migrations/20261221190000_alert_action_views/migration.sql)) crea `public.v_<tabla>` como `UNION ALL` de la tabla en todos los esquemas, con `ies_id` delante, `security_invoker = true` y los enums convertidos a texto.

Incluidas (19): `beneficiaries`, `beneficiary_status_history`, `promotions`, `tracking_records`, `cutoff_grades`, `subject_records`, `english_records`, `wellbeing_indicators`, `interviews`, `self_reports`, `condonation_plans`, `condonation_plan_versions`, `plan_activities`, `activity_executions`, `evidences`, `risk_assessments`, `alerts`, `tasks`, `alert_actions`.

Sin vista (6): `promotion_evaluations`, `promotion_exceptions`, `wellbeing_frequencies`, `self_report_answers`, `alert_history`, `self_report_reminders`.

Sin ningún esquema con la tabla, la vista no existe; varias rutas lo comprueban con `to_regclass`. No son materializadas: cada consulta recorre todos los esquemas.

## Índices

46 índices secundarios en `public` y 50 en cada esquema de IES (además de las PK); se listan por tabla en el [diccionario](data-dictionary.md). Parciales: `report_exports_active`, `risk_jobs_pending_idx`, `alerts_open_cause_key`, `alerts_pending_notice_idx`.

## Divergencias entre Prisma y SQL

Columnas, nombres, tipos y nulabilidad coinciden (única diferencia de notación: `report_exports` usa `timestamptz` sin precisión en SQL y `Timestamptz(6)` en Prisma, equivalentes). Lo que existe en SQL y `schema.prisma` no expresa:

| Elemento                         | Detalle                                                                      |
| -------------------------------- | ---------------------------------------------------------------------------- |
| CHECK                            | 33 en `public`, 48 por esquema de IES                                        |
| Índices parciales y de expresión | Los cuatro parciales y `ies_tax_id_lower_key`                                |
| `NULLS NOT DISTINCT`             | En la unicidad de `ies_grading_models` (Prisma declara un `@@unique` normal) |
| FK entre esquemas                | 35 por esquema de IES                                                        |
| Triggers, funciones y vistas     | Todos                                                                        |
| Enums duplicados                 | `RiskDimension` y `RiskLevel` existen en `public` y en cada esquema          |
| Valores generados por el cliente | `uuid()` y `@updatedAt` no tienen default en SQL                             |

`user`, `session`, `account`, `verification`, `jwks` y `audit_logs.created_at` usan `TIMESTAMP(3)` sin zona; el resto, `TIMESTAMPTZ`.

## Seguridad de la base de datos

| Aspecto                   | Estado                                                                                                                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Roles y mínimo privilegio | No implementado. API y job usan la misma `DATABASE_URL`; en `docker-compose.yml` es el usuario de `POSTGRES_USER`. Ese rol ejecuta DDL y puede desactivar triggers (F-DB-001). ADR-004 reconoce que la separación no se impone. |
| RLS                       | No implementado                                                                                                                                                                                                                 |
| Bitácora                  | Append-only por trigger; no protege contra el propietario de la tabla                                                                                                                                                           |
| Contraseñas               | Hash en `account.password` (better-auth)                                                                                                                                                                                        |
| Sesiones                  | `session.token` en texto                                                                                                                                                                                                        |
| Claves JWT                | `jwks.privateKey`; el código no desactiva el cifrado por defecto de better-auth (pendiente de verificación en ejecución)                                                                                                        |
| Datos personales          | Sin cifrado a nivel de columna; los informes generados viven en el volumen `report_data` (no en la base) hasta que se descargan o expiran (24 h)                                                                                |
| TLS                       | El código no configura `ssl`; depende de `DATABASE_URL`                                                                                                                                                                         |
| Inyección SQL             | El SQL crudo revisado va parametrizado y `Prisma.raw` recibe nombres de esquema validados o constantes; no se auditó cada consulta                                                                                              |
