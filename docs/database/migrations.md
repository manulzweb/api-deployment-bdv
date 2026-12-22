# Migraciones y semillas

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`.

## Dos historiales

|               | `public`                                         | Inquilinos                                                                                                       |
| ------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Configuración | [`prisma.config.ts`](../../app/prisma.config.ts) | [`prisma.tenant.config.ts`](../../app/prisma.tenant.config.ts) (`TENANT_SCHEMA`)                                 |
| Carpeta       | `app/prisma/migrations/`                         | `app/prisma/tenant/migrations/`                                                                                  |
| Registro      | `public._prisma_migrations`                      | `<esquema>._prisma_migrations`                                                                                   |
| Aplicar       | `npm run db:migrate`                             | `npm run db:migrate:tenants`                                                                                     |
| Crear         | `npm run db:migrate:dev`                         | `sh scripts/new-tenant-migration.sh <nombre>` (diff contra `HEAD`; `migrate dev` no sirve por las FK a `public`) |

No hay migraciones de reversión. El SQL que Prisma no genera (CHECK, triggers, FK entre esquemas, índices parciales) se escribe a mano.

## Historial `public` (20)

| Migración                                        | Cambio                                                                         |
| ------------------------------------------------ | ------------------------------------------------------------------------------ |
| `20261210000000_auth`                            | Tablas de better-auth                                                          |
| `20261210162233_audit_logs`                      | Bitácora y triggers append-only                                                |
| `20261211120000_english_roles`                   | Renombra `estudianteId` y roles (actualiza datos)                              |
| `20261211180000_ies_and_academic_periods`        | IES, periodos, configuración por IES                                           |
| `20261212190000_program_data`                    | Programas, modelos, reglas, catálogos, índice, funciones de inquilino y vistas |
| `20261214110000_fix_database_schema`             | Índices, FK de `user`, CHECK `NOT VALID`                                       |
| `20261214120000_user_status_and_constraints`     | `user.status` y CHECK de rol                                                   |
| `20261214120100_fix_database_triggers_and_views` | Bloqueo de versiones, índice de beneficiarios in situ, 18 vistas               |
| `20261214130000_validate_user_constraints`       | Valida CHECK si no hay filas inválidas (si las hay, `WARNING`)                 |
| `20261215000000_grading_rules`                   | 1-6 cortes, triggers de publicación y ayudas de inquilino                      |
| `20261215100000_period_closure_request`          | Solicitud de cierre                                                            |
| `20261216100000_self_report_question_bank`       | Banco Q01-Q26 (datos, sin puntajes)                                            |
| `20261217010000_period_grade_deadline`           | `grade_deadline > end_date`                                                    |
| `20261220120000_risk_engine`                     | `risk_policies`, `risk_jobs`, triggers de cierre                               |
| `20261221090000_report_exports`                  | Exportaciones                                                                  |
| `20261221120000_report_export_retries`           | Reintentos                                                                     |
| `20261222120000_report_download_audit`           | Valor de enum `REPORT_DOWNLOAD`                                                |
| `20261221160000_activity_catalog`                | Catálogo de actividades (datos)                                                |
| `20261221180000_risk_job_retries`                | Reintentos de riesgo; actualiza reglas simuladas si existen                    |
| `20261221190000_alert_action_views`              | Vista 19 (`v_alert_actions`)                                                   |
| `20261221190000_evidence_download_audit`         | Valor de enum `EVIDENCE_DOWNLOAD`                                              |

## Historial de inquilino (15)

| Migración                                             | Cambio                                                | Riesgo en datos                                                   |
| ----------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------- |
| `20261212190000_init`                                 | 17 tablas, FK a `public`, CHECK, trigger de índice    | —                                                                 |
| `20261214152714_fix_tenant_constraints`               | Índices y CHECK `NOT VALID`                           | —                                                                 |
| `20261215000000_cutoff_grade_correction_reason`       | Columna `correction_reason`                           | —                                                                 |
| `20261215000100_grading_rules`                        | Triggers de calificación y CHECK `NOT VALID`          | —                                                                 |
| `20261216100000_self_report_answers`                  | Respuestas en filas; `answers` pasa a nulable         | —                                                                 |
| `20261217110000_beneficiary_sex`                      | `sex`                                                 | —                                                                 |
| `20261218120000_wellbeing_scale`                      | Escala y catálogo de bienestar                        | —                                                                 |
| `20261218163551_condonation_plan_traffic_light`       | Semáforo                                              | Falla si hay planes evaluados sin semáforo                        |
| `20261218164139_promotion_evaluations_and_exceptions` | Evaluaciones y excepciones                            | —                                                                 |
| `20261220120000_risk_sources`                         | Triggers de encolado y carga inicial de `risk_jobs`   | Inserta datos                                                     |
| `20261221140000_wellbeing_frequency`                  | `cycle`, nuevo índice único, frecuencias              | —                                                                 |
| `20261221180000_drop_plan_objectives`                 | Mueve `objectives` a `description` y borra la columna | Destructiva                                                       |
| `20261221180000_risk_job_retries`                     | Reinicia intentos al reencolar                        | —                                                                 |
| `20261221190000_alert_followup`                       | `period_id`, historial, acciones, recordatorios       | Marca las alertas existentes como notificadas y cierra duplicadas |
| `20261221200000_drop_excel_file_format`               | Recrea `FileFormat` sin `EXCEL`                       | Falla si hay filas `EXCEL`                                        |

Dos pares de migraciones comparten marca de tiempo (`20261221190000` en `public`, `20261221180000` en inquilinos); el orden lo decide el resto del nombre.

## Job de inquilinos

[`scripts/migrate-tenants.ts`](../../app/scripts/migrate-tenants.ts):

```mermaid
flowchart TD
    A["Leer schema_name de public.ies"] --> B["Comparar carpetas con _prisma_migrations de cada esquema"]
    B --> C{"Hay pendientes?"}
    C -->|"sí"| D["DROP de las vistas public.v_* que leen esquemas de IES"]
    D --> E["prisma migrate deploy en cada esquema pendiente"]
    C -->|"no"| F["bdv_refresh_consolidated_views()"]
    E --> F
    F --> G{"Falló alguna migración?"}
    G -->|"sí"| H["Relanza el primer error"]
    G -->|"no"| I["Fin"]
```

- Intenta todos los esquemas antes de fallar. Sin pendientes, no borra vistas pero sí las reconstruye.
- Entre el DROP y la reconstrucción no hay vistas (F-DB-004). Si un esquema queda con un número de columnas distinto al de los demás, el `UNION ALL` no se puede crear (F-DB-005, potencial).
- Una migración interrumpida queda marcada como fallida (P3009) y requiere intervención manual.
- [`watch-tenants.ts`](../../app/scripts/watch-tenants.ts) repite el job cada `TENANT_WATCH_INTERVAL_SECONDS` (10 s) en el servicio `tenant-migrator` de compose.
- La etapa `migrate` del [`Dockerfile`](../../app/Dockerfile#L23) ejecuta `migrate deploy` y luego el job. En compose de desarrollo, el contenedor `api` también migra al arrancar.

## Semillas

| Archivo                                                                          | Contenido                                                                                                    | Protección                                                                               |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| [`prisma/seed.ts`](../../app/prisma/seed.ts)                                     | Orquesta: `01-public.sql`, usuarios ADMIN y SUPERVISOR, job de inquilinos, `02-tenant.sql`                   | Exige `NODE_ENV` development o test y `SEED_PASSWORD` de 8+ caracteres (`<placeholder>`) |
| [`seeds/01-public.sql`](../../app/prisma/seeds/01-public.sql)                    | 4 IES de demostración, programas, periodos, modelos, reglas, formularios, puntajes de demostración, catálogo | Ninguna propia                                                                           |
| [`seeds/02-tenant.sql`](../../app/prisma/seeds/02-tenant.sql)                    | 450 beneficiarios sintéticos y sus datos; usuarios de estudiantes y operadores                               | Solo actúa sobre las IES `bdv-*`; sin guarda de entorno                                  |
| [`test/support/database-fixture.ts`](../../app/test/support/database-fixture.ts) | Datos mínimos de pruebas                                                                                     | Solo `NODE_ENV=test`                                                                     |

Los inserts usan `ON CONFLICT` o `NOT EXISTS` para poder repetirse. `02-tenant.sql` copia el hash de contraseña del administrador a las cuentas simuladas y borra de `risk_jobs` los trabajos de los periodos pasados. Los datos de catálogo necesarios en producción (banco de preguntas y actividades) van en migraciones.

## Pruebas existentes

| Archivo                                                                                     | Cubre                                                                                             |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [`database-schema.integration-spec.ts`](../../app/test/database-schema.integration-spec.ts) | Migraciones, 19 vistas, FK de usuario, CHECK, índice de beneficiarios, inmutabilidad de versiones |
| [`database-rules.integration-spec.ts`](../../app/test/database-rules.integration-spec.ts)   | Reglas de modelos, notas, cierre y periodo con SQL directo                                        |
| [`tenants.integration-spec.ts`](../../app/test/tenants.integration-spec.ts)                 | Aislamiento de clientes, rollback, trigger de índice, job y vistas ante fallos                    |
| [`seeds.integration-spec.ts`](../../app/test/seeds.integration-spec.ts)                     | Semilla, restricción por entorno e idempotencia                                                   |
