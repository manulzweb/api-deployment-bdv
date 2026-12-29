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

Diagrama: [migraciones](../architecture/diagrams/tecnico/tenants-y-datos.md#migraciones).

- Intenta todos los esquemas antes de fallar. Sin pendientes y con las vistas completas, no cambia nada.
- Una IES con pendientes se marca en `ies.schema_unavailable_since` y sale de las vistas mientras migra; las demás no se enteran. Si falla, queda fuera y el script escribe `Left out of the views: …`. Vuelve sola en la primera pasada en la que ya no tenga pendientes.
- **Una migración nueva de IES afecta a todas a la vez:** las vistas desaparecen hasta que el script termina, y los listados, el panel y los reportes fallan en ese rato.
- **En producción, una sola IES que falle detiene el despliegue:** el script termina con error, `grant-app-role.ts` no se ejecuta y la API, el worker y `tenant-migrator` no arrancan. Hay que reparar esa IES y volver a lanzarlo.
- Las vistas se cambian en una sola transacción, con `lock_timeout` de 3 s. Si una consulta larga las ocupa, el script desiste con `lock timeout` y el vigilante lo repite en la siguiente pasada. En un despliegue, el paso `migrate` falla y hay que volver a lanzarlo.
- En `public`, una migración interrumpida queda marcada como fallida (P3009) y requiere intervención manual.
- [`watch-tenants.ts`](../../app/scripts/watch-tenants.ts) ejecuta el job en el servicio `tenant-migrator` de compose: al arrancar, cuando PostgreSQL avisa de una IES nueva (`NOTIFY bdv_ies_schema`) y cada `TENANT_WATCH_INTERVAL_SECONDS` (60 s) como respaldo.
- Solo corre un migrador a la vez (bloqueo de aviso de PostgreSQL). Un esquema con migraciones que la imagen no conoce es de una versión más nueva y no se toca.
- La API usa una IES solo cuando su esquema tiene todas las migraciones (`public.ies.schema_provisioned_at`).
- Una migración por IES interrumpida (sin fin ni error registrado) se marca como revertida y se aplica de nuevo **solo si no escribe filas**: PostgreSQL pudo confirmarla antes del corte; repetir DDL falla a la vista, pero repetir un cambio de datos lo corrompe sin aviso. Si contiene `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `TRUNCATE`, `WITH` o `COPY`, la ejecución falla y una persona decide con `prisma migrate resolve`.
- El healthcheck del servicio falla si ninguna pasada ha terminado bien en unos 3 minutos. Una sola IES con una migración fallida lo deja en rojo: el log dice cuál.
- La etapa `migrate` del [`Dockerfile`](../../app/Dockerfile#L23) ejecuta `migrate deploy` y luego el job. En compose de desarrollo, el contenedor `api` también migra al arrancar.

## Datos de prueba

El arranque aplica las migraciones sin cargar datos de demostración. Las pruebas de integración crean sus propios datos en PostgreSQL temporal con [la configuración de pruebas](../../app/test/setup/database-fixture.ts), limitada a `NODE_ENV=test`.

## Pruebas existentes

| Archivo                                                                                                                | Cubre                                                                                             |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [`database-schema.integration-spec.ts`](../../app/test/integration/infrastructure/database-schema.integration-spec.ts) | Migraciones, 19 vistas, FK de usuario, CHECK, índice de beneficiarios, inmutabilidad de versiones |
| [`database-rules.integration-spec.ts`](../../app/test/integration/infrastructure/database-rules.integration-spec.ts)   | Reglas de modelos, notas, cierre y periodo con SQL directo                                        |
| [`tenants.integration-spec.ts`](../../app/test/integration/institutions/tenants.integration-spec.ts)                   | Aislamiento de clientes, rollback, trigger de índice, job y vistas ante fallos                    |

## Rol de base de datos del migrador (revisión, sin aplicar)

`tenant-migrator` usa hoy las credenciales del dueño de la base; la API y el worker no. Un rol propio es posible y necesitaría:

| Necesita                                                                                                 | Para                                        |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `CREATE` sobre la base                                                                                   | Crear los esquemas `ies_*`                  |
| Ser dueño de los esquemas `ies_*` y sus tablas                                                           | `ALTER` y `DROP` de las migraciones por IES |
| Ser dueño de las vistas `public.v_*` y `CREATE` en `public`                                              | Reconstruir las vistas                      |
| `SELECT` y `UPDATE` sobre `public.ies`                                                                   | Leer las IES y marcar su estado             |
| `USAGE` de los tipos y ejecución de las funciones de `public`, y escritura en `public.beneficiary_index` | Tablas y triggers de cada IES               |
| `ALTER DEFAULT PRIVILEGES FOR ROLE` hacia el rol de la API                                               | Que la API acceda a los esquemas nuevos     |

No se aplica todavía: obliga a transferir la propiedad de los esquemas y vistas ya creados, y el job `migrate` de cada despliegue debe seguir pudiendo cambiarlos. La lista sale de leer los scripts y **no se ha probado**.
