# Especificación de la base de datos de Beca de tu Vida

## 1. Base de datos

- Motor: PostgreSQL.
- ORM: Prisma 7 con `@prisma/adapter-pg`; el cliente compartido se genera en `src/generated/prisma` y el cliente de esquema por IES en `src/generated/prisma-tenant`.
- Esquemas:
  - `prisma/schema.prisma` (`public`): tablas compartidas entre todas las IES (autenticación, bitácora, IES, programas, periodos, modelos de calificación, reglas, catálogos e índice de beneficiarios).
  - `prisma/tenant/schema.prisma` (`ies_<code>`): tablas operativas por IES (beneficiarios, seguimiento, notas, entrevistas, autorreportes, planes de condonación, evidencias, riesgo, alertas y tareas).
  - La decisión de un esquema por IES y sus reglas están en `docs/architecture/adr/ADR-004-one-schema-per-ies.md`. La API llega al esquema de una IES con `TenantPrismaService` y `TenantTransactionRunner` (`src/database/`); todos los clientes comparten una sola pool de conexiones.
- Migraciones:
  - Compartidas: `prisma/migrations/` (`npm run db:migrate`).
  - Por IES: `prisma/tenant/migrations/` (`npm run db:migrate:tenants`, usando `scripts/migrate-tenants.ts`).
- Vistas consolidadas: `public.v_<table>` (19 vistas creadas por `public.bdv_refresh_consolidated_views()`) para consultas globales de Secretaría (`ADMIN`, `SUPERVISOR`).
- Conexión: `DATABASE_URL` (ver `prisma.config.ts` y `prisma.tenant.config.ts`).
- Datos iniciales: `npm run seed` (`SEED_PASSWORD=...`, ver `seeders.md`).

## 2. Tablas existentes

### user, session, account, verification, jwks

Son de better-auth: sus nombres de tabla y columna deben coincidir con los que espera `src/modules/auth/config/better-auth.config.ts`.

Campos propios en `user`:

- `role`: TEXT, no nulo, por defecto `'STUDENT'`. Valores: `ADMIN`, `SUPERVISOR`, `IES_OPERATOR`, `STUDENT`.
- `iesId`: TEXT, nulo, con FK a `ies(id)` (`ON DELETE RESTRICT`). IES del operador (o del estudiante).
- `studentId`: TEXT, único y nulo, con FK a `beneficiary_index(beneficiary_id)` (`ON DELETE RESTRICT`). Registro del estudiante, para el rol `STUDENT`.

### audit_logs

- `id`: UUID, clave primaria.
- `user_id`, `user_role`: TEXT, no nulos.
- `ies_id`: TEXT, nulo.
- `action`: enum `AuditAction` (`CREATE`, `UPDATE`, `SOFT_DELETE`, `STATUS_CHANGE`, `PROMOTION`, `PERIOD_REOPEN`, `EVIDENCE_UPLOAD`, `REPORT_EXPORT`).
- `entity`, `entity_id`: TEXT, no nulos.
- `student_id`: TEXT, nulo.
- `old_value`, `new_value`: JSONB, nulos.
- `reason`: TEXT, nulo.
- `source_ip`: TEXT, nulo.
- `created_at`: TIMESTAMP, no nulo.

Índices: `(student_id, created_at)`, `user_id`, `ies_id`, `(entity, entity_id)`, `created_at`.

Un trigger rechaza `UPDATE`, `DELETE` y `TRUNCATE`.

## 3. Estado de tablas y persistencia en runtime

Las tablas en `public` y por esquema IES (`ies_<code>`) ya existen en las migraciones. En runtime, la autenticación, la bitácora, las IES, los programas, los periodos y los beneficiarios usan Prisma. Al crear una IES se genera `ies.schema_name`, pero el esquema lo crea el job de migración (`npm run db:migrate:tenants`), nunca la API.

### ies

- `id`: UUID, clave primaria.
- `name`: VARCHAR(200), no nulo.
- `tax_id`: VARCHAR(30), único sin distinguir mayúsculas (`ies_tax_id_lower_key`), no nulo.
- `schema_name`: VARCHAR(63), único y nulo hasta crear el esquema (`^ies_[a-z0-9_]{2,40}$`).
- `contact_info`: JSONB, nulo.
- `status`: `DRAFT` | `ACTIVE` | `INACTIVE`, no nulo.
- `delegates_grading_model`: BOOLEAN, no nulo (`false` por defecto).
- `created_at`, `updated_at`: TIMESTAMPTZ.

### academic_periods

- `id`: UUID, clave primaria.
- `code`: VARCHAR(30), único, no nulo.
- `start_date`, `end_date`, `grade_deadline`: TIMESTAMPTZ, no nulos (`start_date < grade_deadline <= end_date`).
- `grade_cutoff_windows`, `self_report_windows`: JSONB.
- `status`: `SCHEDULED` | `OPEN` | `CLOSED`, no nulo.
- `created_at`, `updated_at`: TIMESTAMPTZ.

### period_ies_configs

- `period_id`: FK a `academic_periods`.
- `ies_id`: FK a `ies`.
- `extended_deadline`: TIMESTAMPTZ, nulo.
- `extension_reason`: TEXT, nulo.
- `closed`: BOOLEAN, no nulo.
- `closed_at`: TIMESTAMPTZ, nulo.
- `closing_reason`: TEXT, nulo.
- Clave única: `(period_id, ies_id)`.

### beneficiaries (en cada esquema `ies_<code>`) y `public.beneficiary_index`

Campos de `specs/features/beneficiaries/spec.md`: `full_name`, `document_number` (único global vía `public.beneficiary_index` sincronizado por el trigger `trg_beneficiaries_sync_index`), `email`, `phone`, `origin_school`, `program_id`, `current_semester`, `admission_date`, `cohort_year`, `status`.

### Autorreportes (HU-14)

- `public.self_report_questions` y `public.self_report_options`: banco cargado por migración. `score` es nulo hasta aprobar la escala oficial; los seeds de desarrollo ponen una escala de demostración.
- `public.self_report_forms`: versiones; `questions` guarda una copia inmutable de cada pregunta habilitada (texto, tipo, orden, obligatoriedad, condición, si puntúa, y sus opciones con puntaje) tal como estaba al publicar, y `trend_bands` las bandas de tendencia. Un cambio del banco no altera las versiones publicadas. Las versiones del formato antiguo se conservan y se leen como `legacy`.
- `ies_<código>.self_report_answers`: una fila por respuesta, con FK compuesta `(question_id, option_id)` a las opciones de esa pregunta. No está en las vistas consolidadas: se lee por IES.

### `promotion_evaluations` y `promotion_exceptions` (en cada esquema `ies_<code>`) y `public.v_promotions`

- `public.v_promotions`: vista consolidada existente de las promociones ejecutadas (`promotions`).
- `promotion_evaluations`: propuesta pre-ejecución por `(beneficiary_id, period_id)` con `computed_classification`, `effective_classification`, `evaluated_rules` (JSONB), `current_semester`, `program_duration_semesters` y rastro de ajuste manual.
- `promotion_exceptions`: solicitud de excepción por `(beneficiary_id, period_id)` con `reason`, `status` (`PENDING`, `APPROVED`, `REJECTED`), revisores y `review_comment` obligatorio al rechazar.

### Bienestar y proyecto de vida (HU-12)

- `ies_<código>.wellbeing_indicators`: un indicador por `(tracking_record_id, indicator)`. HU-12 añade `scale` (`LEVEL` o `NUMERIC`), `registered_by_id` y `updated_by_id` (FK a `public."user"`, `ON DELETE SET NULL`). Con `scale` no nula, tres CHECK exigen un valor de su escala (`LOW`/`MEDIUM`/`HIGH` o `1`–`5`), un indicador del catálogo en su dimensión y observaciones de 1 a 1000 caracteres. Las filas anteriores a HU-12 conservan `scale` nula y sus datos originales.
- El trigger `trg_wellbeing_indicators_valid` (`bdv_tracking_detail_valid`) rechaza escribir en una ficha `CLOSED` o en un periodo cerrado, también para la IES.

## 4. Reglas de calificación

La base de datos hace cumplir el número de cortes de cada IES (de 1 a 6), los pesos, la escala, el bloqueo de lo publicado o enviado y el cierre. La lista completa, comparada con el diseño funcional, está en `docs/guides/reglas-diseno-base-de-datos.md`.

## 5. Migraciones

### Esquema `public` (`prisma/migrations/`)

| Migración                                        | Contenido                                                                                                     |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `20261210000000_auth`                            | Tablas de better-auth                                                                                         |
| `20261210162233_audit_logs`                      | Enum `AuditAction`, tabla `audit_logs` y trigger de solo inserción                                            |
| `20261211120000_english_roles`                   | `estudianteId` → `studentId`; roles `OPERADOR` → `IES_OPERATOR` y `ESTUDIANTE` → `STUDENT`                    |
| `20261211180000_ies_and_academic_periods`        | Tablas `ies`, `academic_periods` y `period_ies_configs`                                                       |
| `20261212190000_program_data`                    | Tablas de programas, modelos de calificación, reglas, catálogos, `beneficiary_index` y vistas                 |
| `20261214110000_fix_database_schema`             | FKs e índices de `user`, índices de reglas/asignaciones y checks de plazos, pesos y formularios (`NOT VALID`) |
| `20261214120000_user_status_and_constraints`     | Estado de la cuenta y checks de rol y alcance (`NOT VALID`)                                                   |
| `20261214120100_fix_database_triggers_and_views` | Bloqueo de versiones `ARCHIVED`, actualización en sitio de `beneficiary_index` y 18 vistas consolidadas       |
| `20261214130000_validate_user_constraints`       | Valida los checks de `user` que ninguna fila incumple                                                         |
| `20261215000000_grading_rules`                   | Reglas de calificación de `public`                                                                            |
| `20261216100000_self_report_question_bank`       | HU-14: banco de 26 preguntas, opciones, enum `SelfReportResponseType` y `self_report_forms.trend_bands`       |

### Esquema por IES (`prisma/tenant/migrations/`)

| Migración                                             | Contenido                                                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `20261212190000_init`                                 | Tablas de beneficiarios, seguimiento, planes de condonación, evidencias, riesgo, alertas, tareas  |
| `20261214152714_fix_tenant_constraints`               | Índices de `beneficiaries`, `condonation_plans` y `evidences` y checks de integridad en tenant    |
| `20261215000000_cutoff_grade_correction_reason`       | Columna `cutoff_grades.correction_reason`                                                         |
| `20261215000100_grading_rules`                        | Reglas de notas, fichas y cierres (checks `NOT VALID`)                                            |
| `20261216100000_self_report_answers`                  | HU-14: `self_report_answers` (una fila por respuesta) y `self_reports.answers` admite nulo        |
| `20261218120000_wellbeing_scale`                      | HU-12: escala, usuarios y CHECK de catálogo, valor y observaciones en `wellbeing_indicators`      |
| `20261218164139_promotion_evaluations_and_exceptions` | HU-09 / BDV-011: tablas `promotion_evaluations` y `promotion_exceptions` con checks de integridad |

### Cómo se aplican

- `public` primero (`npm run db:migrate`) y después cada IES (`node scripts/migrate-tenants.ts`). Una IES con `schema_name` nulo no recibe esquema.
- `migrate-tenants.ts` solo migra los esquemas con migraciones pendientes. Una IES con pendientes se marca antes en `ies.schema_unavailable_since` y sale de las vistas `public.v_*`: Postgres no deja borrar ni cambiar el tipo de una columna que lee una vista. Las demás IES siguen en ellas. **Una migración nueva de IES deja a todas con pendientes a la vez:** durante ese despliegue las vistas no existen y los listados, el panel y los reportes consolidados fallan hasta que termina. Al terminar, en una sola transacción, se quita la marca a las que migraron y se regeneran las vistas. Una IES que falla queda fuera hasta que se repare, el script sigue con las demás y termina con código 3 (el despliegue arranca las demás y después falla en `check-tenants`). Sin pendientes y con las vistas completas no cambia nada. Regenerar las vistas espera como mucho 3 s por un bloqueo (`lock_timeout`); si no puede, el siguiente intento lo repite.
- `public.bdv_ies_missing_from_views()` dice qué IES tienen datos que las vistas no leen. Mientras haya alguna, cerrar un periodo que la incluye o cambiar la política de riesgo que le aplica responde `409`; si además la IES ya había funcionado, las consultas que la incluyen responden `503` (`IES_DATA_UNAVAILABLE`) y los reportes no se generan.
- En desarrollo, el servicio `tenant-migrator` de `deploy/compose/docker-compose.dev.yml` corre `scripts/watch-tenants.ts`, que ejecuta `migrate-tenants.ts` al arrancar, con cada IES nueva (`NOTIFY`) y cada `TENANT_WATCH_INTERVAL_SECONDS` (60 s por defecto): una IES registrada por la API recibe su esquema en segundos, sin que la API ejecute DDL (ADR-004). La API solo usa un esquema cuando tiene todas sus migraciones; antes responde que la IES no está lista.
- En producción, los dos pasos los corre una sola vez por despliegue la imagen de la etapa `migrate` del `Dockerfile` (`docker build --target migrate`), antes de arrancar la API nueva. La imagen `runtime` no trae la CLI de Prisma ni las migraciones.
