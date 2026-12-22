# Diccionario de datos

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Fuente: migraciones SQL en `app/prisma/` (contrastadas con los `schema.prisma`).

Convenciones: "Nulo" es la nulabilidad en SQL. Los valores por defecto son los de la base de datos: los `@default(uuid())` y `@updatedAt` de Prisma los pone el cliente, por lo que no aparecen aquí y el SQL directo debe suministrarlos. `UK (compuesta)` indica que la columna forma parte de un índice único de varias columnas. Las referencias sin FK se listan en [data-model.md](data-model.md#referencias-lógicas-sin-fk). Las restricciones `NOT VALID` se aplican a filas nuevas o modificadas; `user_status_check`, `user_role_check` y `user_role_scope_check` se validan después si no hay filas que las incumplan (`20261214130000_validate_user_constraints`).

Totales: esquema `public` 26 tablas y 235 columnas; cada esquema `ies_*` 25 tablas y 273 columnas (sin contar `_prisma_migrations`).

## Esquema `public`

### Enumeraciones

| Tipo                        | Valores                                                                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `AuditAction`               | CREATE, UPDATE, SOFT_DELETE, STATUS_CHANGE, PROMOTION, PERIOD_REOPEN, EVIDENCE_UPLOAD, REPORT_EXPORT, EVIDENCE_DOWNLOAD, REPORT_DOWNLOAD |
| `IesStatus`                 | DRAFT, ACTIVE, INACTIVE                                                                                                                  |
| `PeriodStatus`              | SCHEDULED, OPEN, CLOSED                                                                                                                  |
| `ProgramSchedule`           | DAY, NIGHT, MIXED, VIRTUAL                                                                                                               |
| `GradingModelType`          | SINGLE_GRADE, CUTOFFS                                                                                                                    |
| `SingleGradeMode`           | DIRECT, AVERAGE                                                                                                                          |
| `AverageType`               | SIMPLE, WEIGHTED                                                                                                                         |
| `CutoffGradeType`           | WEIGHTED, CUMULATIVE, PROGRESS                                                                                                           |
| `MissingCutoffPolicy`       | EXCLUDE, ZERO                                                                                                                            |
| `Periodicity`               | SEMIANNUAL, QUARTERLY, FOUR_MONTH, ANNUAL                                                                                                |
| `EnglishMode`               | NOT_APPLICABLE, CURRICULAR, EXTRACURRICULAR                                                                                              |
| `GradingModelVersionStatus` | DRAFT, PUBLISHED, ARCHIVED                                                                                                               |
| `RiskDimension`             | ACADEMIC, WELLBEING, LIFE_PROJECT, CONDONATION, OVERALL                                                                                  |
| `RiskLevel`                 | NO_DATA, MINIMAL, LOW, MODERATE, HIGH                                                                                                    |
| `SelfReportResponseType`    | FREQUENCY, INTENSITY, BINARY, OPEN_TEXT                                                                                                  |

### `user`

Cuentas de acceso (better-auth) con rol y alcance. Creada en `20261210000000_auth`.

| Columna         | Tipo SQL     | Nulo | Default             | Claves                                             | Descripción                                                  |
| --------------- | ------------ | ---- | ------------------- | -------------------------------------------------- | ------------------------------------------------------------ |
| `id`            | TEXT         | no   | —                   | PK                                                 | Identificador de la cuenta                                   |
| `name`          | TEXT         | no   | —                   | —                                                  | Nombre visible                                               |
| `email`         | TEXT         | no   | —                   | UK                                                 | Correo de acceso, único (distingue mayúsculas a nivel de BD) |
| `emailVerified` | BOOLEAN      | no   | `false`             | —                                                  | Correo verificado                                            |
| `image`         | TEXT         | sí   | —                   | —                                                  | URL de imagen                                                |
| `createdAt`     | TIMESTAMP(3) | no   | `CURRENT_TIMESTAMP` | —                                                  | Fecha de creación                                            |
| `updatedAt`     | TIMESTAMP(3) | no   | `CURRENT_TIMESTAMP` | —                                                  | Fecha de última modificación                                 |
| `role`          | TEXT         | no   | `'STUDENT'`         | —                                                  | ADMIN, SUPERVISOR, IES_OPERATOR o STUDENT                    |
| `iesId`         | TEXT         | sí   | —                   | FK ies.id (RESTRICT)                               | IES del operador o del estudiante                            |
| `studentId`     | TEXT         | sí   | —                   | UK; FK beneficiary_index.beneficiary_id (RESTRICT) | Beneficiario asociado (rol STUDENT)                          |
| `status`        | TEXT         | no   | `'ACTIVE'`          | —                                                  | ACTIVE o INACTIVE                                            |

Índices: `user_email_key` UNIQUE `(email)`; `user_studentId_key` UNIQUE `(studentId)`; `user_iesId_idx` `(iesId)`.

Restricciones CHECK:

- `user_status_check`: `"status" IN ('ACTIVE', 'INACTIVE')` (declarada `NOT VALID`)
- `user_role_check`: `"role" IN ('ADMIN', 'SUPERVISOR', 'IES_OPERATOR', 'STUDENT')` (declarada `NOT VALID`)
- `user_role_scope_check`: `("role" IN ('ADMIN', 'SUPERVISOR') AND "iesId" IS NULL AND "studentId" IS NULL) OR ("role" = 'IES_OPERATOR' AND "iesId" IS NOT NULL AND "studentId" IS NULL) OR ("role" = 'STUDENT' AND "studentId" IS NOT NULL)` (declarada `NOT VALID`)

### `session`

Sesiones de better-auth. Creada en `20261210000000_auth`.

| Columna     | Tipo SQL     | Nulo | Default             | Claves               | Descripción                                                      |
| ----------- | ------------ | ---- | ------------------- | -------------------- | ---------------------------------------------------------------- |
| `id`        | TEXT         | no   | —                   | PK                   | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `expiresAt` | TIMESTAMP(3) | no   | —                   | —                    | Vencimiento                                                      |
| `token`     | TEXT         | no   | —                   | UK                   | Token de sesión (texto, único)                                   |
| `createdAt` | TIMESTAMP(3) | no   | `CURRENT_TIMESTAMP` | —                    | Fecha de creación                                                |
| `updatedAt` | TIMESTAMP(3) | no   | —                   | —                    | Fecha de última modificación                                     |
| `ipAddress` | TEXT         | sí   | —                   | —                    | IP de origen                                                     |
| `userAgent` | TEXT         | sí   | —                   | —                    | Agente de usuario                                                |
| `userId`    | TEXT         | no   | —                   | FK user.id (CASCADE) | Cuenta dueña                                                     |

Índices: `session_token_key` UNIQUE `(token)`; `session_userId_idx` `(userId)`.

### `account`

Credenciales por proveedor (better-auth). Creada en `20261210000000_auth`.

| Columna                 | Tipo SQL     | Nulo | Default             | Claves               | Descripción                                                      |
| ----------------------- | ------------ | ---- | ------------------- | -------------------- | ---------------------------------------------------------------- |
| `id`                    | TEXT         | no   | —                   | PK                   | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `accountId`             | TEXT         | no   | —                   | —                    | Id en el proveedor (= user.id para credential)                   |
| `providerId`            | TEXT         | no   | —                   | —                    | Proveedor (credential)                                           |
| `userId`                | TEXT         | no   | —                   | FK user.id (CASCADE) | Cuenta dueña                                                     |
| `accessToken`           | TEXT         | sí   | —                   | —                    | Token OAuth (sin uso observado)                                  |
| `refreshToken`          | TEXT         | sí   | —                   | —                    | Token OAuth (sin uso observado)                                  |
| `idToken`               | TEXT         | sí   | —                   | —                    | Token OAuth (sin uso observado)                                  |
| `accessTokenExpiresAt`  | TIMESTAMP(3) | sí   | —                   | —                    | Vencimiento OAuth                                                |
| `refreshTokenExpiresAt` | TIMESTAMP(3) | sí   | —                   | —                    | Vencimiento OAuth                                                |
| `scope`                 | TEXT         | sí   | —                   | —                    | Alcance OAuth                                                    |
| `password`              | TEXT         | sí   | —                   | —                    | Hash de la contraseña                                            |
| `createdAt`             | TIMESTAMP(3) | no   | `CURRENT_TIMESTAMP` | —                    | Fecha de creación                                                |
| `updatedAt`             | TIMESTAMP(3) | no   | —                   | —                    | Fecha de última modificación                                     |

Índices: `account_userId_idx` `(userId)`.

### `verification`

Tokens de un solo uso (restablecimiento e invitación). Creada en `20261210000000_auth`.

| Columna      | Tipo SQL     | Nulo | Default             | Claves | Descripción                                                      |
| ------------ | ------------ | ---- | ------------------- | ------ | ---------------------------------------------------------------- |
| `id`         | TEXT         | no   | —                   | PK     | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `identifier` | TEXT         | no   | —                   | —      | Clave del token (prefijo de reset + token)                       |
| `value`      | TEXT         | no   | —                   | —      | Valor; en tokens de reset, user.id                               |
| `expiresAt`  | TIMESTAMP(3) | no   | —                   | —      | Vencimiento                                                      |
| `createdAt`  | TIMESTAMP(3) | no   | `CURRENT_TIMESTAMP` | —      | Fecha de creación                                                |
| `updatedAt`  | TIMESTAMP(3) | no   | `CURRENT_TIMESTAMP` | —      | Fecha de última modificación                                     |

Índices: `verification_identifier_idx` `(identifier)`.

### `jwks`

Claves de firma JWT (plugin jwt). Creada en `20261210000000_auth`.

| Columna      | Tipo SQL     | Nulo | Default | Claves | Descripción                                                      |
| ------------ | ------------ | ---- | ------- | ------ | ---------------------------------------------------------------- |
| `id`         | TEXT         | no   | —       | PK     | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `publicKey`  | TEXT         | no   | —       | —      | Clave pública                                                    |
| `privateKey` | TEXT         | no   | —       | —      | Clave privada (cifrado gestionado por better-auth)               |
| `createdAt`  | TIMESTAMP(3) | no   | —       | —      | Fecha de creación                                                |
| `expiresAt`  | TIMESTAMP(3) | sí   | —       | —      | Vencimiento                                                      |
| `alg`        | TEXT         | sí   | —       | —      | Algoritmo (EdDSA)                                                |
| `crv`        | TEXT         | sí   | —       | —      | Curva (Ed25519)                                                  |

### `audit_logs`

Bitácora append-only. Creada en `20261210162233_audit_logs`.

| Columna      | Tipo SQL         | Nulo | Default             | Claves | Descripción                                                      |
| ------------ | ---------------- | ---- | ------------------- | ------ | ---------------------------------------------------------------- |
| `id`         | TEXT             | no   | —                   | PK     | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `user_id`    | TEXT             | no   | —                   | —      | Autor (user.id o "system"); sin FK                               |
| `user_role`  | TEXT             | no   | —                   | —      | Rol del autor al registrar                                       |
| `ies_id`     | TEXT             | sí   | —                   | —      | IES afectada; sin FK                                             |
| `action`     | enum AuditAction | no   | —                   | —      | Acción auditada                                                  |
| `entity`     | TEXT             | no   | —                   | —      | Nombre de la entidad                                             |
| `entity_id`  | TEXT             | no   | —                   | —      | Id de la entidad; sin FK                                         |
| `student_id` | TEXT             | sí   | —                   | —      | Beneficiario afectado; sin FK                                    |
| `old_value`  | JSONB            | sí   | —                   | —      | Valor anterior (saneado)                                         |
| `new_value`  | JSONB            | sí   | —                   | —      | Valor nuevo (saneado)                                            |
| `reason`     | TEXT             | sí   | —                   | —      | Motivo                                                           |
| `source_ip`  | TEXT             | sí   | —                   | —      | IP de origen (solo la escribe el interceptor)                    |
| `created_at` | TIMESTAMP(3)     | no   | `CURRENT_TIMESTAMP` | —      | Fecha de creación                                                |

Índices: `audit_logs_student_id_created_at_idx` `(student_id, created_at)`; `audit_logs_user_id_idx` `(user_id)`; `audit_logs_ies_id_idx` `(ies_id)`; `audit_logs_entity_entity_id_idx` `(entity, entity_id)`; `audit_logs_created_at_idx` `(created_at)`.

### `ies`

Instituciones de educación superior (inquilinos). Creada en `20261211180000_ies_and_academic_periods`.

| Columna                   | Tipo SQL       | Nulo | Default             | Claves | Descripción                                                      |
| ------------------------- | -------------- | ---- | ------------------- | ------ | ---------------------------------------------------------------- |
| `id`                      | TEXT           | no   | —                   | PK     | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `name`                    | VARCHAR(200)   | no   | —                   | —      | Nombre                                                           |
| `tax_id`                  | VARCHAR(30)    | no   | —                   | UK     | NIT; único sin distinguir mayúsculas                             |
| `contact_info`            | JSONB          | sí   | —                   | —      | Datos de contacto (JSON)                                         |
| `status`                  | enum IesStatus | no   | `'DRAFT'`           | —      | DRAFT, ACTIVE o INACTIVE                                         |
| `created_at`              | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —      | Fecha de creación                                                |
| `updated_at`              | TIMESTAMPTZ(3) | no   | —                   | —      | Fecha de última modificación                                     |
| `delegates_grading_model` | BOOLEAN        | no   | `false`             | —      | La IES puede configurar su modelo de calificación                |
| `schema_name`             | VARCHAR(63)    | sí   | —                   | UK     | Esquema PostgreSQL de la IES                                     |

Índices: `ies_tax_id_key` UNIQUE `(tax_id)`; `ies_name_idx` `(name)`; `ies_schema_name_key` UNIQUE `(schema_name)`; `ies_tax_id_lower_key` UNIQUE `(lower(tax_id))`.

Restricciones CHECK:

- `ies_schema_name_check`: `"schema_name" ~ '^ies_[a-z0-9_]{2,40}$'`

### `academic_periods`

Periodos académicos comunes. Creada en `20261211180000_ies_and_academic_periods`.

| Columna                | Tipo SQL          | Nulo | Default             | Claves | Descripción                                                      |
| ---------------------- | ----------------- | ---- | ------------------- | ------ | ---------------------------------------------------------------- |
| `id`                   | TEXT              | no   | —                   | PK     | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `code`                 | VARCHAR(30)       | no   | —                   | UK     | Código (ej. 2026-1)                                              |
| `start_date`           | TIMESTAMPTZ(3)    | no   | —                   | —      | Inicio                                                           |
| `end_date`             | TIMESTAMPTZ(3)    | no   | —                   | —      | Fin                                                              |
| `grade_deadline`       | TIMESTAMPTZ(3)    | no   | —                   | —      | Plazo ordinario de notas (posterior a end_date)                  |
| `grade_cutoff_windows` | JSONB             | no   | `'[]'`              | —      | Ventanas de cortes (JSON)                                        |
| `self_report_windows`  | JSONB             | no   | `'[]'`              | —      | Ventanas de autorreporte (JSON)                                  |
| `status`               | enum PeriodStatus | no   | `'SCHEDULED'`       | —      | SCHEDULED, OPEN o CLOSED                                         |
| `created_at`           | TIMESTAMPTZ(3)    | no   | `CURRENT_TIMESTAMP` | —      | Fecha de creación                                                |
| `updated_at`           | TIMESTAMPTZ(3)    | no   | —                   | —      | Fecha de última modificación                                     |

Índices: `academic_periods_code_key` UNIQUE `(code)`; `academic_periods_status_idx` `(status)`; `academic_periods_start_date_idx` `(start_date)`.

Restricciones CHECK:

- `academic_periods_dates_check`: `"end_date" > "start_date"`
- `academic_periods_grade_deadline_check`: `"grade_deadline" > "start_date"` (declarada `NOT VALID`)

### `period_ies_configs`

Prórroga y cierre de un periodo por IES. Creada en `20261211180000_ies_and_academic_periods`.

| Columna                   | Tipo SQL       | Nulo | Default             | Claves                                            | Descripción                                                      |
| ------------------------- | -------------- | ---- | ------------------- | ------------------------------------------------- | ---------------------------------------------------------------- |
| `id`                      | TEXT           | no   | —                   | PK                                                | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `period_id`               | TEXT           | no   | —                   | UK (compuesta); FK academic_periods.id (RESTRICT) | Periodo                                                          |
| `ies_id`                  | TEXT           | no   | —                   | UK (compuesta); FK ies.id (RESTRICT)              | IES                                                              |
| `extended_deadline`       | TIMESTAMPTZ(3) | sí   | —                   | —                                                 | Plazo extendido                                                  |
| `extension_reason`        | TEXT           | sí   | —                   | —                                                 | Motivo de la prórroga                                            |
| `closed`                  | BOOLEAN        | no   | `false`             | —                                                 | Cerrado para la IES                                              |
| `closed_at`               | TIMESTAMPTZ(3) | sí   | —                   | —                                                 | Fecha de cierre                                                  |
| `closing_reason`          | TEXT           | sí   | —                   | —                                                 | Motivo de cierre                                                 |
| `created_at`              | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                                                 | Fecha de creación                                                |
| `updated_at`              | TIMESTAMPTZ(3) | no   | —                   | —                                                 | Fecha de última modificación                                     |
| `closure_requested_at`    | TIMESTAMPTZ(3) | sí   | —                   | —                                                 | Solicitud de cierre                                              |
| `closure_requested_by_id` | TEXT           | sí   | —                   | FK user.id (RESTRICT)                             | Quién solicitó                                                   |
| `closure_request_reason`  | TEXT           | sí   | —                   | —                                                 | Motivo de la solicitud                                           |

Índices: `period_ies_configs_ies_id_idx` `(ies_id)`; `period_ies_configs_period_id_ies_id_key` UNIQUE `(period_id, ies_id)`.

Restricciones CHECK:

- `period_ies_configs_extension_check`: `"extended_deadline" IS NULL OR "extension_reason" IS NOT NULL`
- `period_ies_configs_closed_check`: `NOT "closed" OR "closed_at" IS NOT NULL`
- `period_ies_configs_closure_request_pair_check`: `("closure_requested_at" IS NULL) = ("closure_requested_by_id" IS NULL)` (declarada `NOT VALID`)

### `programs`

Programas académicos de cada IES. Creada en `20261212190000_program_data`.

| Columna              | Tipo SQL             | Nulo | Default             | Claves                               | Descripción                                                      |
| -------------------- | -------------------- | ---- | ------------------- | ------------------------------------ | ---------------------------------------------------------------- |
| `id`                 | TEXT                 | no   | —                   | PK                                   | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `ies_id`             | TEXT                 | no   | —                   | UK (compuesta); FK ies.id (RESTRICT) | IES dueña                                                        |
| `name`               | VARCHAR(200)         | no   | —                   | UK (compuesta)                       | Nombre                                                           |
| `duration_semesters` | INTEGER              | no   | —                   | —                                    | Duración en semestres                                            |
| `schedule`           | enum ProgramSchedule | no   | —                   | UK (compuesta)                       | Jornada                                                          |
| `active`             | BOOLEAN              | no   | `true`              | —                                    | Programa vigente                                                 |
| `created_at`         | TIMESTAMPTZ(3)       | no   | `CURRENT_TIMESTAMP` | —                                    | Fecha de creación                                                |
| `updated_at`         | TIMESTAMPTZ(3)       | no   | —                   | —                                    | Fecha de última modificación                                     |

Índices: `programs_ies_id_name_schedule_key` UNIQUE `(ies_id, name, schedule)`.

Restricciones CHECK:

- `programs_duration_check`: `"duration_semesters" > 0`

### `grading_models`

Cabecera de un modelo de calificación. Creada en `20261212190000_program_data`.

| Columna      | Tipo SQL              | Nulo | Default             | Claves | Descripción                                                      |
| ------------ | --------------------- | ---- | ------------------- | ------ | ---------------------------------------------------------------- |
| `id`         | TEXT                  | no   | —                   | PK     | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `code`       | VARCHAR(50)           | no   | —                   | UK     | Código único                                                     |
| `name`       | VARCHAR(200)          | no   | —                   | —      | Nombre                                                           |
| `model_type` | enum GradingModelType | no   | —                   | —      | SINGLE_GRADE o CUTOFFS                                           |
| `active`     | BOOLEAN               | no   | `true`              | —      | Vigente                                                          |
| `created_at` | TIMESTAMPTZ(3)        | no   | `CURRENT_TIMESTAMP` | —      | Fecha de creación                                                |
| `updated_at` | TIMESTAMPTZ(3)        | no   | —                   | —      | Fecha de última modificación                                     |

Índices: `grading_models_code_key` UNIQUE `(code)`.

### `grading_model_versions`

Versiones de un modelo; inmutables al publicarse. Creada en `20261212190000_program_data`.

| Columna                  | Tipo SQL                       | Nulo | Default             | Claves                                          | Descripción                                                      |
| ------------------------ | ------------------------------ | ---- | ------------------- | ----------------------------------------------- | ---------------------------------------------------------------- |
| `id`                     | TEXT                           | no   | —                   | PK                                              | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `grading_model_id`       | TEXT                           | no   | —                   | UK (compuesta); FK grading_models.id (RESTRICT) | Modelo                                                           |
| `version`                | INTEGER                        | no   | —                   | UK (compuesta)                                  | Número de versión                                                |
| `source_version_id`      | TEXT                           | sí   | —                   | FK grading_model_versions.id (SET NULL)         | Versión de origen                                                |
| `scale_min`              | DECIMAL(5,2)                   | no   | —                   | —                                               | Mínimo de la escala                                              |
| `scale_max`              | DECIMAL(5,2)                   | no   | —                   | —                                               | Máximo de la escala                                              |
| `decimals`               | INTEGER                        | no   | `1`                 | —                                               | Decimales (0-2)                                                  |
| `passing_grade`          | DECIMAL(5,2)                   | no   | —                   | —                                               | Nota aprobatoria                                                 |
| `risk_threshold`         | DECIMAL(5,2)                   | sí   | —                   | —                                               | Umbral de riesgo                                                 |
| `periodicity`            | enum Periodicity               | no   | —                   | —                                               | Periodicidad                                                     |
| `tracks_attendance`      | BOOLEAN                        | no   | `false`             | —                                               | Controla asistencia                                              |
| `min_attendance_pct`     | DECIMAL(5,2)                   | sí   | —                   | —                                               | Asistencia mínima %                                              |
| `english_mode`           | enum EnglishMode               | no   | `'NOT_APPLICABLE'`  | —                                               | Modo de inglés                                                   |
| `english_passing_grade`  | DECIMAL(5,2)                   | sí   | —                   | —                                               | Nota de inglés                                                   |
| `tracks_merits`          | BOOLEAN                        | no   | `false`             | —                                               | Registra méritos                                                 |
| `tracks_failed_subjects` | BOOLEAN                        | no   | `false`             | —                                               | Controla materias reprobadas                                     |
| `max_failed_subjects`    | INTEGER                        | sí   | —                   | —                                               | Máximo de materias reprobadas                                    |
| `status`                 | enum GradingModelVersionStatus | no   | `'DRAFT'`           | —                                               | DRAFT, PUBLISHED o ARCHIVED                                      |
| `published_by_id`        | TEXT                           | sí   | —                   | FK user.id (SET NULL)                           | Quién publicó                                                    |
| `published_at`           | TIMESTAMPTZ(3)                 | sí   | —                   | —                                               | Fecha de publicación                                             |
| `created_at`             | TIMESTAMPTZ(3)                 | no   | `CURRENT_TIMESTAMP` | —                                               | Fecha de creación                                                |
| `updated_at`             | TIMESTAMPTZ(3)                 | no   | —                   | —                                               | Fecha de última modificación                                     |

Índices: `grading_model_versions_grading_model_id_version_key` UNIQUE `(grading_model_id, version)`.

Restricciones CHECK:

- `grading_model_versions_version_check`: `"version" > 0`
- `grading_model_versions_scale_check`: `"scale_max" > "scale_min"`
- `grading_model_versions_decimals_check`: `"decimals" BETWEEN 0 AND 2`
- `grading_model_versions_passing_grade_check`: `"passing_grade" BETWEEN "scale_min" AND "scale_max"`
- `grading_model_versions_risk_threshold_check`: `"risk_threshold" IS NULL OR "risk_threshold" BETWEEN "scale_min" AND "scale_max"`
- `grading_model_versions_attendance_check`: `NOT "tracks_attendance" OR "min_attendance_pct" BETWEEN 0 AND 100`
- `grading_model_versions_english_check`: `"english_mode" = 'NOT_APPLICABLE' OR "english_passing_grade" IS NOT NULL`
- `grading_model_versions_failed_subjects_check`: `NOT "tracks_failed_subjects" OR "max_failed_subjects" >= 0`
- `grading_model_versions_published_check`: `"status" <> 'PUBLISHED' OR ("published_by_id" IS NOT NULL AND "published_at" IS NOT NULL)`

### `single_grade_configs`

Configuración de versiones SINGLE_GRADE. Creada en `20261212190000_program_data`.

| Columna        | Tipo SQL             | Nulo | Default             | Claves                                     | Descripción                  |
| -------------- | -------------------- | ---- | ------------------- | ------------------------------------------ | ---------------------------- |
| `version_id`   | TEXT                 | no   | —                   | PK; FK grading_model_versions.id (CASCADE) | Versión                      |
| `mode`         | enum SingleGradeMode | no   | —                   | —                                          | DIRECT o AVERAGE             |
| `grade_count`  | INTEGER              | no   | —                   | —                                          | Número de notas              |
| `average_type` | enum AverageType     | sí   | —                   | —                                          | SIMPLE o WEIGHTED            |
| `created_at`   | TIMESTAMPTZ(3)       | no   | `CURRENT_TIMESTAMP` | —                                          | Fecha de creación            |
| `updated_at`   | TIMESTAMPTZ(3)       | no   | —                   | —                                          | Fecha de última modificación |

Restricciones CHECK:

- `single_grade_configs_mode_check`: `("mode" = 'DIRECT' AND "grade_count" = 1 AND "average_type" IS NULL) OR ("mode" = 'AVERAGE' AND "grade_count" BETWEEN 2 AND 5 AND "average_type" IS NOT NULL)`

### `cutoff_configs`

Configuración de versiones CUTOFFS. Creada en `20261212190000_program_data`.

| Columna                 | Tipo SQL                 | Nulo | Default             | Claves                                     | Descripción                     |
| ----------------------- | ------------------------ | ---- | ------------------- | ------------------------------------------ | ------------------------------- |
| `version_id`            | TEXT                     | no   | —                   | PK; FK grading_model_versions.id (CASCADE) | Versión                         |
| `cutoff_count`          | INTEGER                  | no   | —                   | —                                          | Número de cortes (1-6)          |
| `grade_type`            | enum CutoffGradeType     | no   | —                   | —                                          | WEIGHTED, CUMULATIVE o PROGRESS |
| `project_progress`      | BOOLEAN                  | sí   | —                   | —                                          | Proyectar nota (solo PROGRESS)  |
| `missing_cutoff_policy` | enum MissingCutoffPolicy | no   | `'EXCLUDE'`         | —                                          | EXCLUDE o ZERO                  |
| `created_at`            | TIMESTAMPTZ(3)           | no   | `CURRENT_TIMESTAMP` | —                                          | Fecha de creación               |
| `updated_at`            | TIMESTAMPTZ(3)           | no   | —                   | —                                          | Fecha de última modificación    |

Restricciones CHECK:

- `cutoff_configs_progress_check`: `("grade_type" = 'PROGRESS') = ("project_progress" IS NOT NULL)`
- `cutoff_configs_count_check`: `"cutoff_count" BETWEEN 1 AND 6` (declarada `NOT VALID`)

### `grading_model_components`

Notas o cortes de una versión. Creada en `20261212190000_program_data`.

| Columna      | Tipo SQL       | Nulo | Default             | Claves                                                 | Descripción                                                      |
| ------------ | -------------- | ---- | ------------------- | ------------------------------------------------------ | ---------------------------------------------------------------- |
| `id`         | TEXT           | no   | —                   | PK                                                     | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `version_id` | TEXT           | no   | —                   | UK (compuesta); FK grading_model_versions.id (CASCADE) | Versión                                                          |
| `position`   | INTEGER        | no   | —                   | UK (compuesta)                                         | Orden (1-6)                                                      |
| `name`       | VARCHAR(100)   | no   | —                   | —                                                      | Nombre                                                           |
| `weight_pct` | DECIMAL(5,2)   | sí   | —                   | —                                                      | Peso %                                                           |
| `required`   | BOOLEAN        | no   | `true`              | —                                                      | Obligatorio                                                      |
| `created_at` | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                                                      | Fecha de creación                                                |
| `updated_at` | TIMESTAMPTZ(3) | no   | —                   | —                                                      | Fecha de última modificación                                     |

Índices: `grading_model_components_version_id_position_key` UNIQUE `(version_id, position)`.

Restricciones CHECK:

- `grading_model_components_weight_check`: `"weight_pct" IS NULL OR ("weight_pct" > 0 AND "weight_pct" <= 100)`
- `grading_model_components_position_check`: `"position" BETWEEN 1 AND 6` (declarada `NOT VALID`)

### `ies_grading_models`

Asignación de versiones a IES/programa por periodos. Creada en `20261212190000_program_data`.

| Columna            | Tipo SQL       | Nulo | Default             | Claves                                            | Descripción                                                      |
| ------------------ | -------------- | ---- | ------------------- | ------------------------------------------------- | ---------------------------------------------------------------- |
| `id`               | TEXT           | no   | —                   | PK                                                | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `ies_id`           | TEXT           | no   | —                   | UK (compuesta); FK ies.id (RESTRICT)              | IES                                                              |
| `program_id`       | TEXT           | sí   | —                   | UK (compuesta); FK programs.id (SET NULL)         | Programa; NULL = todos                                           |
| `version_id`       | TEXT           | no   | —                   | FK grading_model_versions.id (RESTRICT)           | Versión publicada                                                |
| `from_period_id`   | TEXT           | no   | —                   | UK (compuesta); FK academic_periods.id (RESTRICT) | Desde                                                            |
| `to_period_id`     | TEXT           | sí   | —                   | FK academic_periods.id (SET NULL)                 | Hasta; NULL = vigente                                            |
| `reason`           | TEXT           | sí   | —                   | —                                                 | Motivo                                                           |
| `registered_by_id` | TEXT           | no   | —                   | FK user.id (RESTRICT)                             | Quién registró                                                   |
| `registered_at`    | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                                                 | Fecha de registro                                                |

Índices: `ies_grading_models_version_id_idx` `(version_id)`; `ies_grading_models_ies_id_program_id_from_period_id_key` UNIQUE `(ies_id, program_id, from_period_id)` `NULLS NOT DISTINCT`; `ies_grading_models_from_period_id_idx` `(from_period_id)`; `ies_grading_models_to_period_id_idx` `(to_period_id)`.

### `promotion_rules`

Reglas de promoción (global si version_id es NULL). Creada en `20261212190000_program_data`.

| Columna      | Tipo SQL       | Nulo | Default             | Claves                                  | Descripción                                                      |
| ------------ | -------------- | ---- | ------------------- | --------------------------------------- | ---------------------------------------------------------------- |
| `id`         | TEXT           | no   | —                   | PK                                      | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `version_id` | TEXT           | sí   | —                   | FK grading_model_versions.id (SET NULL) | Versión                                                          |
| `indicator`  | VARCHAR(100)   | no   | —                   | —                                       | Indicador (texto libre)                                          |
| `operator`   | VARCHAR(10)    | no   | —                   | —                                       | Operador (texto libre)                                           |
| `value`      | DECIMAL(7,2)   | no   | —                   | —                                       | Valor                                                            |
| `blocking`   | BOOLEAN        | no   | `true`              | —                                       | Bloquea la promoción                                             |
| `created_at` | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                                       | Fecha de creación                                                |
| `updated_at` | TIMESTAMPTZ(3) | no   | —                   | —                                       | Fecha de última modificación                                     |

Índices: `promotion_rules_version_id_idx` `(version_id)`.

### `risk_rules`

Reglas del semáforo de riesgo. Creada en `20261212190000_program_data`.

| Columna      | Tipo SQL           | Nulo | Default             | Claves                                  | Descripción                                                      |
| ------------ | ------------------ | ---- | ------------------- | --------------------------------------- | ---------------------------------------------------------------- |
| `id`         | TEXT               | no   | —                   | PK                                      | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `version_id` | TEXT               | sí   | —                   | FK grading_model_versions.id (SET NULL) | Versión; NULL = global                                           |
| `dimension`  | enum RiskDimension | no   | —                   | —                                       | Dimensión                                                        |
| `indicator`  | VARCHAR(100)       | no   | —                   | —                                       | Indicador (texto libre)                                          |
| `operator`   | VARCHAR(10)        | no   | —                   | —                                       | Operador (texto libre)                                           |
| `value`      | DECIMAL(7,2)       | no   | —                   | —                                       | Valor                                                            |
| `level`      | enum RiskLevel     | no   | —                   | —                                       | Nivel resultante                                                 |
| `weight`     | DECIMAL(5,2)       | sí   | —                   | —                                       | Peso                                                             |
| `created_at` | TIMESTAMPTZ(3)     | no   | `CURRENT_TIMESTAMP` | —                                       | Fecha de creación                                                |
| `updated_at` | TIMESTAMPTZ(3)     | no   | —                   | —                                       | Fecha de última modificación                                     |

Índices: `risk_rules_version_id_idx` `(version_id)`.

Restricciones CHECK:

- `risk_rules_weight_check`: `"weight" IS NULL OR ("weight" > 0 AND "weight" <= 100)` (declarada `NOT VALID`)

### `self_report_forms`

Versiones del cuestionario de autorreporte. Creada en `20261212190000_program_data`.

| Columna       | Tipo SQL       | Nulo | Default             | Claves | Descripción                                                      |
| ------------- | -------------- | ---- | ------------------- | ------ | ---------------------------------------------------------------- |
| `id`          | TEXT           | no   | —                   | PK     | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `version`     | INTEGER        | no   | —                   | UK     | Número de versión                                                |
| `questions`   | JSONB          | no   | —                   | —      | Copia de preguntas y opciones (JSON)                             |
| `active`      | BOOLEAN        | no   | `true`              | —      | Vigente                                                          |
| `created_at`  | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —      | Fecha de creación                                                |
| `trend_bands` | JSONB          | sí   | —                   | —      | Bandas de tendencia (JSON)                                       |

Índices: `self_report_forms_version_key` UNIQUE `(version)`.

Restricciones CHECK:

- `self_report_forms_version_check`: `"version" > 0` (declarada `NOT VALID`)

### `activity_catalog`

Catálogo de actividades de condonación. Creada en `20261212190000_program_data`.

| Columna      | Tipo SQL       | Nulo | Default             | Claves | Descripción                                                      |
| ------------ | -------------- | ---- | ------------------- | ------ | ---------------------------------------------------------------- |
| `id`         | TEXT           | no   | —                   | PK     | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `name`       | VARCHAR(200)   | no   | —                   | UK     | Nombre único                                                     |
| `is_other`   | BOOLEAN        | no   | `false`             | —      | Opción "Otra"                                                    |
| `active`     | BOOLEAN        | no   | `true`              | —      | Disponible                                                       |
| `created_at` | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —      | Fecha de creación                                                |

Índices: `activity_catalog_name_key` UNIQUE `(name)`.

### `beneficiary_index`

Índice global de documentos: en qué IES está cada beneficiario. Creada en `20261212190000_program_data`.

| Columna           | Tipo SQL       | Nulo | Default             | Claves               | Descripción                                                             |
| ----------------- | -------------- | ---- | ------------------- | -------------------- | ----------------------------------------------------------------------- |
| `document_number` | VARCHAR(30)    | no   | —                   | PK                   | Documento, único entre IES                                              |
| `ies_id`          | TEXT           | no   | —                   | FK ies.id (RESTRICT) | IES                                                                     |
| `beneficiary_id`  | TEXT           | no   | —                   | UK                   | beneficiaries.id del esquema de la IES (lógica, la mantiene un trigger) |
| `created_at`      | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                    | Fecha de creación                                                       |
| `updated_at`      | TIMESTAMPTZ(3) | no   | —                   | —                    | Fecha de última modificación                                            |

Índices: `beneficiary_index_beneficiary_id_key` UNIQUE `(beneficiary_id)`; `beneficiary_index_ies_id_idx` `(ies_id)`.

### `self_report_questions`

Banco de preguntas. Creada en `20261216100000_self_report_question_bank`.

| Columna               | Tipo SQL                    | Nulo | Default             | Claves                               | Descripción                                                      |
| --------------------- | --------------------------- | ---- | ------------------- | ------------------------------------ | ---------------------------------------------------------------- |
| `id`                  | TEXT                        | no   | —                   | PK                                   | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `code`                | VARCHAR(20)                 | no   | —                   | UK                                   | Código (Q01..Q26)                                                |
| `text`                | VARCHAR(500)                | no   | —                   | —                                    | Enunciado                                                        |
| `response_type`       | enum SelfReportResponseType | no   | —                   | —                                    | Tipo de respuesta                                                |
| `required`            | BOOLEAN                     | no   | `true`              | —                                    | Obligatoria por defecto                                          |
| `scored`              | BOOLEAN                     | no   | `true`              | —                                    | Cuenta en el promedio                                            |
| `display_order`       | INTEGER                     | no   | —                   | UK                                   | Orden                                                            |
| `condition_option_id` | TEXT                        | sí   | —                   | FK self_report_options.id (RESTRICT) | Se muestra solo si se elige esta opción                          |
| `created_at`          | TIMESTAMPTZ(3)              | no   | `CURRENT_TIMESTAMP` | —                                    | Fecha de creación                                                |
| `updated_at`          | TIMESTAMPTZ(3)              | no   | —                   | —                                    | Fecha de última modificación                                     |

Índices: `self_report_questions_code_key` UNIQUE `(code)`; `self_report_questions_display_order_key` UNIQUE `(display_order)`; `self_report_questions_condition_option_id_idx` `(condition_option_id)`.

Restricciones CHECK:

- `self_report_questions_display_order_check`: `"display_order" > 0`
- `self_report_questions_open_text_scored_check`: `"response_type" <> 'OPEN_TEXT' OR NOT "scored"`

### `self_report_options`

Opciones de preguntas cerradas. Creada en `20261216100000_self_report_question_bank`.

| Columna         | Tipo SQL       | Nulo | Default             | Claves                                                 | Descripción                                                      |
| --------------- | -------------- | ---- | ------------------- | ------------------------------------------------------ | ---------------------------------------------------------------- |
| `id`            | TEXT           | no   | —                   | PK; UK (compuesta)                                     | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `question_id`   | TEXT           | no   | —                   | UK (compuesta); FK self_report_questions.id (RESTRICT) | Pregunta                                                         |
| `label`         | VARCHAR(100)   | no   | —                   | —                                                      | Etiqueta                                                         |
| `value`         | VARCHAR(50)    | no   | —                   | UK (compuesta)                                         | Valor                                                            |
| `score`         | DECIMAL(5,2)   | sí   | —                   | —                                                      | Puntaje (NULL sin escala aprobada)                               |
| `display_order` | INTEGER        | no   | —                   | UK (compuesta)                                         | Orden                                                            |
| `created_at`    | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                                                      | Fecha de creación                                                |
| `updated_at`    | TIMESTAMPTZ(3) | no   | —                   | —                                                      | Fecha de última modificación                                     |

Índices: `self_report_options_question_id_value_key` UNIQUE `(question_id, value)`; `self_report_options_question_id_display_order_key` UNIQUE `(question_id, display_order)`; `self_report_options_question_id_id_key` UNIQUE `(question_id, id)`.

Restricciones CHECK:

- `self_report_options_display_order_check`: `"display_order" > 0`
- `self_report_options_score_check`: `"score" IS NULL OR "score" >= 0`

### `risk_policies`

Política de riesgo global y por IES. Creada en `20261220120000_risk_engine`.

| Columna      | Tipo SQL       | Nulo | Default | Claves                  | Descripción                  |
| ------------ | -------------- | ---- | ------- | ----------------------- | ---------------------------- |
| `scope`      | TEXT           | no   | —       | PK                      | "global" o "ies:<id>"        |
| `ies_id`     | TEXT           | sí   | —       | UK; FK ies.id (CASCADE) | IES; NULL = global           |
| `settings`   | JSONB          | no   | —       | —                       | Parámetros (JSON)            |
| `updated_at` | TIMESTAMPTZ(3) | no   | `now()` | —                       | Fecha de última modificación |

Restricciones CHECK:

- `risk_policies_check (sin nombre explicito)`: `scope = COALESCE('ies:' || ies_id, 'global')`

### `risk_jobs`

Cola de recálculo de riesgo. Creada en `20261220120000_risk_engine`.

| Columna          | Tipo SQL       | Nulo | Default             | Claves | Descripción                        |
| ---------------- | -------------- | ---- | ------------------- | ------ | ---------------------------------- |
| `ies_id`         | TEXT           | no   | —                   | PK     | IES; sin FK                        |
| `beneficiary_id` | TEXT           | no   | —                   | PK     | Beneficiario (esquema IES); sin FK |
| `period_id`      | TEXT           | no   | —                   | PK     | Periodo; sin FK                    |
| `revision`       | UUID           | no   | `gen_random_uuid()` | —      | Revisión; cambia al reencolar      |
| `is_final`       | BOOLEAN        | no   | `false`             | —      | Cálculo final de cierre            |
| `available_at`   | TIMESTAMPTZ(3) | no   | `now()`             | —      | Disponible desde                   |
| `attempts`       | INTEGER        | no   | `0`                 | —      | Intentos fallidos                  |
| `last_error`     | TEXT           | sí   | —                   | —      | Último error                       |
| `failed_at`      | TIMESTAMPTZ(3) | sí   | —                   | —      | Aparcado tras agotar intentos      |

PK compuesta: `(ies_id, beneficiary_id, period_id)`.

Índices: `risk_jobs_available_at_idx` `(available_at)`; `risk_jobs_pending_idx` `(available_at)` `WHERE failed_at IS NULL`.

### `report_exports`

Exportaciones asíncronas de reportes. Creada en `20261221090000_report_exports`.

| Columna        | Tipo SQL    | Nulo | Default     | Claves                             | Descripción                                                      |
| -------------- | ----------- | ---- | ----------- | ---------------------------------- | ---------------------------------------------------------------- |
| `id`           | TEXT        | no   | —           | PK                                 | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `owner_id`     | TEXT        | no   | —           | UK (parcial); FK user.id (CASCADE) | Solicitante                                                      |
| `owner_role`   | TEXT        | no   | —           | —                                  | Rol del solicitante                                              |
| `filters`      | JSONB       | no   | —           | —                                  | Filtros (JSON)                                                   |
| `status`       | TEXT        | no   | `'PENDING'` | —                                  | PENDING, RUNNING, READY, FAILED, EXPIRED                         |
| `created_at`   | TIMESTAMPTZ | no   | `now()`     | —                                  | Fecha de creación                                                |
| `started_at`   | TIMESTAMPTZ | sí   | —           | —                                  | Inicio de ejecución                                              |
| `finished_at`  | TIMESTAMPTZ | sí   | —           | —                                  | Fin                                                              |
| `row_count`    | INTEGER     | sí   | —           | —                                  | Filas                                                            |
| `file_data`    | BYTEA       | sí   | —           | —                                  | Archivo generado (bytea)                                         |
| `lease_id`     | TEXT        | sí   | —           | —                                  | Arriendo del worker                                              |
| `attempts`     | INTEGER     | no   | `0`         | —                                  | Veces tomado                                                     |
| `available_at` | TIMESTAMPTZ | no   | `now()`     | —                                  | Reintentable desde                                               |

Índices: `report_exports_owner` `(owner_id,created_at DESC)`; `report_exports_active` UNIQUE `(owner_id)` `WHERE status IN ('PENDING','RUNNING')`; `report_exports_pending` `(status, available_at)`.

Restricciones CHECK:

- `report_exports_status_check`: `status IN ('PENDING','RUNNING','READY','FAILED','EXPIRED')`
- `report_exports_attempts_check`: `attempts >= 0`

## Esquemas de IES (`ies_*`)

### Enumeraciones

| Tipo                       | Valores                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| `RiskDimension`            | ACADEMIC, WELLBEING, LIFE_PROJECT, CONDONATION, OVERALL                                                |
| `RiskLevel`                | NO_DATA, MINIMAL, LOW, MODERATE, HIGH                                                                  |
| `BeneficiaryStatus`        | ACTIVE, SUSPENDED, WITHDRAWN, GRADUATED (desde `20261221220000_merge_beneficiary_statuses`)            |
| `BeneficiaryStatusCause`   | SUSPENSION, DEFERRAL, WITHDRAWAL, BENEFIT_LOSS, GRADUATION, CONDONATION                                |
| `PromotionResult`          | PROMOTED, NOT_PROMOTED, EXCEPTION_APPROVED                                                             |
| `AcademicStatus`           | PASSED, FAILED, AT_RISK                                                                                |
| `TrackingRecordStatus`     | OPEN, CLOSURE_REQUESTED, CORRECTION_PENDING, CLOSED                                                    |
| `CutoffGradeStatus`        | DRAFT, SUBMITTED                                                                                       |
| `SubjectStatus`            | IN_PROGRESS, PASSED, FAILED, CANCELLED, VALIDATED                                                      |
| `WellbeingDimension`       | WELLBEING, LIFE_PROJECT                                                                                |
| `IntervieweeRole`          | STAFF, TEACHER, DIRECTOR, GUARDIAN                                                                     |
| `SelfReportTrend`          | VERY_POSITIVE, POSITIVE, NEUTRAL, ON_ALERT                                                             |
| `CondonationPlanStatus`    | DRAFT, IN_REVIEW, APPROVED, REJECTED, IN_PROGRESS, REPORT_SUBMITTED, COMPLETED, PARTIAL, NOT_COMPLETED |
| `DurationUnit`             | HOURS, DAYS, WEEKS, MONTHS                                                                             |
| `EvidenceStatus`           | PENDING, ACCEPTED, REJECTED                                                                            |
| `RiskTrend`                | IMPROVING, STABLE, WORSENING                                                                           |
| `FollowUpStatus`           | OPEN, CLOSED                                                                                           |
| `BeneficiarySex`           | FEMALE, MALE, OTHER, NOT_REPORTED                                                                      |
| `WellbeingScale`           | LEVEL, NUMERIC                                                                                         |
| `TrafficLight`             | GREEN, YELLOW, RED                                                                                     |
| `PromotionClassification`  | ELIGIBLE, NOT_ELIGIBLE, REQUIRES_DECISION                                                              |
| `PromotionExceptionStatus` | PENDING, APPROVED, REJECTED                                                                            |
| `FileFormat`               | PDF, WORD, JPG, PNG                                                                                    |

### `beneficiaries`

Becarios de la IES. Creada en `20261212190000_init`.

| Columna            | Tipo SQL                    | Nulo | Default             | Claves                           | Descripción                                                      |
| ------------------ | --------------------------- | ---- | ------------------- | -------------------------------- | ---------------------------------------------------------------- |
| `id`               | TEXT                        | no   | —                   | PK                               | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `full_name`        | VARCHAR(150)                | no   | —                   | —                                | Nombre completo                                                  |
| `document_number`  | VARCHAR(30)                 | no   | —                   | UK                               | Documento                                                        |
| `email`            | VARCHAR(254)                | no   | —                   | —                                | Correo                                                           |
| `phone`            | VARCHAR(16)                 | no   | —                   | —                                | Teléfono                                                         |
| `origin_school`    | VARCHAR(200)                | no   | —                   | —                                | Colegio de origen                                                |
| `program_id`       | TEXT                        | no   | —                   | FK public.programs.id (RESTRICT) | Programa (public.programs)                                       |
| `current_semester` | INTEGER                     | no   | —                   | —                                | Semestre actual                                                  |
| `admission_date`   | DATE                        | no   | —                   | —                                | Fecha de ingreso                                                 |
| `cohort_year`      | INTEGER                     | no   | —                   | —                                | Año de cohorte                                                   |
| `status`           | enum BeneficiaryStatus      | no   | `'ACTIVE'`          | —                                | Estado del beneficio                                             |
| `created_at`       | TIMESTAMPTZ(3)              | no   | `CURRENT_TIMESTAMP` | —                                | Fecha de creación                                                |
| `updated_at`       | TIMESTAMPTZ(3)              | no   | —                   | —                                | Fecha de última modificación                                     |
| `sex`              | enum BeneficiarySex         | no   | `'NOT_REPORTED'`    | —                                | Sexo declarado                                                   |
| `status_cause`     | enum BeneficiaryStatusCause | sí   | —                   | —                                | Causa del estado; `NULL` solo en `ACTIVE`                        |

Índices: `beneficiaries_document_number_key` UNIQUE `(document_number)`; `beneficiaries_status_idx` `(status)`; `beneficiaries_program_id_idx` `(program_id)`; `beneficiaries_cohort_year_idx` `(cohort_year)`; `beneficiaries_email_idx` `(email)`.

Restricciones CHECK:

- `beneficiaries_semester_check`: `"current_semester" >= 1`
- `beneficiaries_cohort_year_check`: `"cohort_year" BETWEEN 1900 AND 9999`
- `beneficiaries_phone_check`: `"phone" ~ '^\+?[0-9]{7,15}$'`
- `beneficiaries_status_cause_check`: cada estado solo admite sus causas (`SUSPENDED`: SUSPENSION o DEFERRAL; `WITHDRAWN`: WITHDRAWAL o BENEFIT_LOSS; `GRADUATED`: GRADUATION o CONDONATION) y `ACTIVE` ninguna

### `beneficiary_status_history`

Historial de estados (solo inserción por convención). Creada en `20261212190000_init`.

| Columna           | Tipo SQL                    | Nulo | Default             | Claves                         | Descripción                                                                                                                   |
| ----------------- | --------------------------- | ---- | ------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `id`              | TEXT                        | no   | —                   | PK                             | Identificador (UUID en texto, generado por la aplicación/Prisma)                                                              |
| `beneficiary_id`  | TEXT                        | no   | —                   | FK beneficiaries.id (RESTRICT) | Beneficiario                                                                                                                  |
| `previous_status` | enum BeneficiaryStatus      | sí   | —                   | —                              | Estado anterior                                                                                                               |
| `new_status`      | enum BeneficiaryStatus      | no   | —                   | —                              | Estado nuevo                                                                                                                  |
| `cause`           | enum BeneficiaryStatusCause | sí   | —                   | —                              | Causa del estado nuevo; `NULL` solo en `ACTIVE`. El cierre de condonación escribe `GRADUATED` → `GRADUATED` con `CONDONATION` |
| `reason`          | TEXT                        | no   | —                   | —                              | Motivo                                                                                                                        |
| `effective_date`  | DATE                        | no   | —                   | —                              | Fecha efectiva                                                                                                                |
| `changed_by_id`   | TEXT                        | no   | —                   | FK public.user.id (RESTRICT)   | Autor                                                                                                                         |
| `created_at`      | TIMESTAMPTZ(3)              | no   | `CURRENT_TIMESTAMP` | —                              | Fecha de creación                                                                                                             |

Índices: `beneficiary_status_history_beneficiary_id_created_at_idx` `(beneficiary_id, created_at)`.

Restricciones CHECK: `beneficiary_status_history_cause_check`, la misma relación entre `new_status` y `cause` que en `beneficiaries`.

### `promotions`

Resultado de la promoción de semestre. Creada en `20261212190000_init`.

| Columna              | Tipo SQL             | Nulo | Default             | Claves                                                   | Descripción                                                      |
| -------------------- | -------------------- | ---- | ------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| `id`                 | TEXT                 | no   | —                   | PK                                                       | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `beneficiary_id`     | TEXT                 | no   | —                   | UK (compuesta); FK beneficiaries.id (RESTRICT)           | Beneficiario                                                     |
| `period_id`          | TEXT                 | no   | —                   | UK (compuesta); FK public.academic_periods.id (RESTRICT) | Periodo                                                          |
| `tracking_record_id` | TEXT                 | sí   | —                   | UK; FK tracking_records.id (SET NULL)                    | Ficha                                                            |
| `previous_semester`  | INTEGER              | no   | —                   | —                                                        | Semestre anterior                                                |
| `new_semester`       | INTEGER              | no   | —                   | —                                                        | Semestre nuevo                                                   |
| `result`             | enum PromotionResult | no   | —                   | —                                                        | Resultado                                                        |
| `evaluated_rules`    | JSONB                | no   | —                   | —                                                        | Reglas evaluadas (JSON)                                          |
| `notes`              | TEXT                 | sí   | —                   | —                                                        | Notas                                                            |
| `registered_by_id`   | TEXT                 | no   | —                   | FK public.user.id (RESTRICT)                             | Autor                                                            |
| `approved_by_id`     | TEXT                 | sí   | —                   | FK public.user.id (SET NULL)                             | Aprobador                                                        |
| `created_at`         | TIMESTAMPTZ(3)       | no   | `CURRENT_TIMESTAMP` | —                                                        | Fecha de creación                                                |

Índices: `promotions_tracking_record_id_key` UNIQUE `(tracking_record_id)`; `promotions_beneficiary_id_period_id_key` UNIQUE `(beneficiary_id, period_id)`.

Restricciones CHECK:

- `promotions_semester_check`: `"new_semester" >= "previous_semester"`
- `promotions_not_promoted_check`: `"result" <> 'NOT_PROMOTED' OR "new_semester" = "previous_semester"` (declarada `NOT VALID`)
- `promotions_exception_check`: `"result" <> 'EXCEPTION_APPROVED' OR "approved_by_id" IS NOT NULL` (declarada `NOT VALID`)

### `tracking_records`

Ficha de seguimiento por beneficiario y periodo. Creada en `20261212190000_init`.

| Columna            | Tipo SQL                  | Nulo | Default             | Claves                                                   | Descripción                                                      |
| ------------------ | ------------------------- | ---- | ------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| `id`               | TEXT                      | no   | —                   | PK                                                       | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `beneficiary_id`   | TEXT                      | no   | —                   | UK (compuesta); FK beneficiaries.id (RESTRICT)           | Beneficiario                                                     |
| `period_id`        | TEXT                      | no   | —                   | UK (compuesta); FK public.academic_periods.id (RESTRICT) | Periodo                                                          |
| `program_id`       | TEXT                      | no   | —                   | FK public.programs.id (RESTRICT)                         | Programa                                                         |
| `semester`         | INTEGER                   | no   | —                   | —                                                        | Semestre                                                         |
| `version_id`       | TEXT                      | no   | —                   | FK public.grading_model_versions.id (RESTRICT)           | Versión del modelo de calificación                               |
| `estimated_grade`  | DECIMAL(5,2)              | sí   | —                   | —                                                        | Nota estimada                                                    |
| `final_grade`      | DECIMAL(5,2)              | sí   | —                   | —                                                        | Nota final                                                       |
| `normalized_grade` | DECIMAL(5,2)              | sí   | —                   | —                                                        | Nota 0-100                                                       |
| `academic_status`  | enum AcademicStatus       | sí   | —                   | —                                                        | PASSED, FAILED, AT_RISK                                          |
| `attendance_pct`   | DECIMAL(5,2)              | sí   | —                   | —                                                        | Asistencia %                                                     |
| `failed_subjects`  | INTEGER                   | sí   | —                   | —                                                        | Materias reprobadas                                              |
| `merits`           | TEXT                      | sí   | —                   | —                                                        | Méritos                                                          |
| `observations`     | TEXT                      | sí   | —                   | —                                                        | Observaciones                                                    |
| `recommendations`  | TEXT                      | sí   | —                   | —                                                        | Recomendaciones                                                  |
| `return_comment`   | TEXT                      | sí   | —                   | —                                                        | Comentario de devolución                                         |
| `status`           | enum TrackingRecordStatus | no   | `'OPEN'`            | —                                                        | Estado de la ficha                                               |
| `closed_at`        | TIMESTAMPTZ(3)            | sí   | —                   | —                                                        | Cierre                                                           |
| `created_at`       | TIMESTAMPTZ(3)            | no   | `CURRENT_TIMESTAMP` | —                                                        | Fecha de creación                                                |
| `updated_at`       | TIMESTAMPTZ(3)            | no   | —                   | —                                                        | Fecha de última modificación                                     |

Índices: `tracking_records_period_id_idx` `(period_id)`; `tracking_records_period_id_status_idx` `(period_id, status)`; `tracking_records_beneficiary_id_period_id_key` UNIQUE `(beneficiary_id, period_id)`.

Restricciones CHECK:

- `tracking_records_semester_check`: `"semester" >= 1`
- `tracking_records_attendance_check`: `"attendance_pct" IS NULL OR "attendance_pct" BETWEEN 0 AND 100`
- `tracking_records_normalized_grade_check`: `"normalized_grade" IS NULL OR "normalized_grade" BETWEEN 0 AND 100`
- `tracking_records_failed_subjects_check`: `"failed_subjects" IS NULL OR "failed_subjects" >= 0`
- `tracking_records_closed_check`: `"status" <> 'CLOSED' OR "closed_at" IS NOT NULL` (declarada `NOT VALID`)
- `tracking_records_observations_check`: `"status" NOT IN ('CLOSURE_REQUESTED', 'CLOSED') OR "academic_status" IS NULL OR "academic_status" = 'PASSED' OR btrim(coalesce("observations", '')) <> ''` (declarada `NOT VALID`)
- `tracking_records_return_comment_check`: `"status" <> 'CORRECTION_PENDING' OR btrim(coalesce("return_comment", '')) <> ''` (declarada `NOT VALID`)

### `cutoff_grades`

Nota de un corte/componente. Creada en `20261212190000_init`.

| Columna              | Tipo SQL               | Nulo | Default             | Claves                                                           | Descripción                                                      |
| -------------------- | ---------------------- | ---- | ------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| `id`                 | TEXT                   | no   | —                   | PK                                                               | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `tracking_record_id` | TEXT                   | no   | —                   | UK (compuesta); FK tracking_records.id (CASCADE)                 | Ficha                                                            |
| `component_id`       | TEXT                   | no   | —                   | UK (compuesta); FK public.grading_model_components.id (RESTRICT) | Componente del modelo                                            |
| `grade`              | DECIMAL(5,2)           | sí   | —                   | —                                                                | Nota                                                             |
| `cumulative_grade`   | DECIMAL(5,2)           | sí   | —                   | —                                                                | Nota acumulada                                                   |
| `progress_pct`       | DECIMAL(5,2)           | sí   | —                   | —                                                                | Avance %                                                         |
| `graded_on`          | DATE                   | sí   | —                   | —                                                                | Fecha de calificación                                            |
| `not_graded`         | BOOLEAN                | no   | `false`             | —                                                                | Sin nota                                                         |
| `not_graded_reason`  | TEXT                   | sí   | —                   | —                                                                | Motivo                                                           |
| `notes`              | TEXT                   | sí   | —                   | —                                                                | Notas                                                            |
| `status`             | enum CutoffGradeStatus | no   | `'DRAFT'`           | —                                                                | DRAFT o SUBMITTED                                                |
| `registered_by_id`   | TEXT                   | sí   | —                   | FK public.user.id (SET NULL)                                     | Autor                                                            |
| `submitted_at`       | TIMESTAMPTZ(3)         | sí   | —                   | —                                                                | Envío                                                            |
| `created_at`         | TIMESTAMPTZ(3)         | no   | `CURRENT_TIMESTAMP` | —                                                                | Fecha de creación                                                |
| `updated_at`         | TIMESTAMPTZ(3)         | no   | —                   | —                                                                | Fecha de última modificación                                     |
| `correction_reason`  | TEXT                   | sí   | —                   | —                                                                | Motivo de reapertura                                             |

Índices: `cutoff_grades_tracking_record_id_component_id_key` UNIQUE `(tracking_record_id, component_id)`.

Restricciones CHECK:

- `cutoff_grades_progress_check`: `"progress_pct" IS NULL OR "progress_pct" BETWEEN 0 AND 100`
- `cutoff_grades_not_graded_check`: `NOT "not_graded" OR "not_graded_reason" IS NOT NULL`
- `cutoff_grades_submitted_check`: `"status" <> 'SUBMITTED' OR "submitted_at" IS NOT NULL`
- `cutoff_grades_not_graded_no_grade_check`: `NOT "not_graded" OR ("grade" IS NULL AND "cumulative_grade" IS NULL)` (declarada `NOT VALID`)
- `cutoff_grades_submitted_grade_check`: `"status" <> 'SUBMITTED' OR "not_graded" OR "grade" IS NOT NULL OR "cumulative_grade" IS NOT NULL` (declarada `NOT VALID`)

### `subject_records`

Materias de la ficha. Creada en `20261212190000_init`.

| Columna              | Tipo SQL           | Nulo | Default             | Claves                           | Descripción                                                      |
| -------------------- | ------------------ | ---- | ------------------- | -------------------------------- | ---------------------------------------------------------------- |
| `id`                 | TEXT               | no   | —                   | PK                               | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `tracking_record_id` | TEXT               | no   | —                   | FK tracking_records.id (CASCADE) | Ficha                                                            |
| `name`               | VARCHAR(200)       | no   | —                   | —                                | Materia                                                          |
| `credits`            | INTEGER            | sí   | —                   | —                                | Créditos                                                         |
| `grade`              | DECIMAL(5,2)       | sí   | —                   | —                                | Nota                                                             |
| `status`             | enum SubjectStatus | no   | `'IN_PROGRESS'`     | —                                | Estado                                                           |
| `created_at`         | TIMESTAMPTZ(3)     | no   | `CURRENT_TIMESTAMP` | —                                | Fecha de creación                                                |
| `updated_at`         | TIMESTAMPTZ(3)     | no   | —                   | —                                | Fecha de última modificación                                     |

Índices: `subject_records_tracking_record_id_idx` `(tracking_record_id)`.

Restricciones CHECK:

- `subject_records_credits_check`: `"credits" IS NULL OR "credits" > 0`
- `subject_records_grade_check`: `"grade" IS NULL OR "grade" >= 0` (declarada `NOT VALID`)

### `english_records`

Inglés de la ficha (1:1). Creada en `20261212190000_init`.

| Columna              | Tipo SQL       | Nulo | Default             | Claves                               | Descripción                                                      |
| -------------------- | -------------- | ---- | ------------------- | ------------------------------------ | ---------------------------------------------------------------- |
| `id`                 | TEXT           | no   | —                   | PK                                   | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `tracking_record_id` | TEXT           | no   | —                   | UK; FK tracking_records.id (CASCADE) | Ficha                                                            |
| `applies`            | BOOLEAN        | no   | —                   | —                                    | Aplica                                                           |
| `grade`              | DECIMAL(5,2)   | sí   | —                   | —                                    | Nota                                                             |
| `passed`             | BOOLEAN        | sí   | —                   | —                                    | Aprobado                                                         |
| `language_level`     | VARCHAR(10)    | sí   | —                   | —                                    | Nivel                                                            |
| `created_at`         | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                                    | Fecha de creación                                                |
| `updated_at`         | TIMESTAMPTZ(3) | no   | —                   | —                                    | Fecha de última modificación                                     |

Índices: `english_records_tracking_record_id_key` UNIQUE `(tracking_record_id)`.

Restricciones CHECK:

- `english_records_grade_check`: `"grade" IS NULL OR "grade" >= 0` (declarada `NOT VALID`)

### `wellbeing_indicators`

Indicadores de bienestar y proyecto de vida. Creada en `20261212190000_init`.

| Columna              | Tipo SQL                | Nulo | Default             | Claves                                           | Descripción                                                      |
| -------------------- | ----------------------- | ---- | ------------------- | ------------------------------------------------ | ---------------------------------------------------------------- |
| `id`                 | TEXT                    | no   | —                   | PK                                               | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `tracking_record_id` | TEXT                    | no   | —                   | UK (compuesta); FK tracking_records.id (CASCADE) | Ficha                                                            |
| `dimension`          | enum WellbeingDimension | no   | —                   | —                                                | Dimensión                                                        |
| `indicator`          | VARCHAR(100)            | no   | —                   | UK (compuesta)                                   | Indicador                                                        |
| `value`              | TEXT                    | no   | —                   | —                                                | Valor en su escala                                               |
| `notes`              | TEXT                    | sí   | —                   | —                                                | Notas                                                            |
| `created_at`         | TIMESTAMPTZ(3)          | no   | `CURRENT_TIMESTAMP` | —                                                | Fecha de creación                                                |
| `updated_at`         | TIMESTAMPTZ(3)          | no   | —                   | —                                                | Fecha de última modificación                                     |
| `scale`              | enum WellbeingScale     | sí   | —                   | —                                                | LEVEL o NUMERIC (NULL en filas anteriores a HU-12)               |
| `registered_by_id`   | TEXT                    | sí   | —                   | FK public.user.id (SET NULL)                     | Autor                                                            |
| `updated_by_id`      | TEXT                    | sí   | —                   | FK public.user.id (SET NULL)                     | Último editor                                                    |
| `cycle`              | INTEGER                 | no   | `1`                 | UK (compuesta)                                   | Ciclo de seguimiento                                             |

Índices: `wellbeing_record_indicator_cycle_key` UNIQUE `(tracking_record_id, indicator, cycle)`.

Restricciones CHECK:

- `wellbeing_indicators_scale_value_check`: `"scale" IS NULL OR ("scale" = 'LEVEL' AND "value" IN ('LOW', 'MEDIUM', 'HIGH')) OR ("scale" = 'NUMERIC' AND "value" IN ('1', '2', '3', '4', '5'))`
- `wellbeing_indicators_catalog_check`: `"scale" IS NULL OR ("dimension" = 'WELLBEING' AND "indicator" IN ('PHYSICAL_HEALTH', 'EMOTIONAL_SOCIAL')) OR ("dimension" = 'LIFE_PROJECT' AND "indicator" IN ('GOALS_MOTIVATION', 'ACTION_PLAN'))`
- `wellbeing_indicators_notes_check`: `"scale" IS NULL OR "notes" IS NULL OR char_length("notes") BETWEEN 1 AND 1000`
- `wellbeing_indicators_cycle_check`: `cycle >= 1`

### `interviews`

Entrevistas. Creada en `20261212190000_init`.

| Columna            | Tipo SQL             | Nulo | Default             | Claves                                   | Descripción                                                      |
| ------------------ | -------------------- | ---- | ------------------- | ---------------------------------------- | ---------------------------------------------------------------- |
| `id`               | TEXT                 | no   | —                   | PK                                       | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `beneficiary_id`   | TEXT                 | no   | —                   | FK beneficiaries.id (RESTRICT)           | Beneficiario                                                     |
| `period_id`        | TEXT                 | no   | —                   | FK public.academic_periods.id (RESTRICT) | Periodo                                                          |
| `interviewee_role` | enum IntervieweeRole | no   | —                   | —                                        | Rol del entrevistado                                             |
| `purpose`          | TEXT                 | no   | —                   | —                                        | Propósito                                                        |
| `content`          | TEXT                 | no   | —                   | —                                        | Contenido                                                        |
| `interview_date`   | DATE                 | no   | —                   | —                                        | Fecha                                                            |
| `registered_by_id` | TEXT                 | no   | —                   | FK public.user.id (RESTRICT)             | Autor                                                            |
| `created_at`       | TIMESTAMPTZ(3)       | no   | `CURRENT_TIMESTAMP` | —                                        | Fecha de creación                                                |
| `updated_at`       | TIMESTAMPTZ(3)       | no   | —                   | —                                        | Fecha de última modificación                                     |

Índices: `interviews_beneficiary_id_period_id_idx` `(beneficiary_id, period_id)`.

### `self_reports`

Autorreporte por ventana. Creada en `20261212190000_init`.

| Columna          | Tipo SQL             | Nulo | Default             | Claves                                                   | Descripción                                                      |
| ---------------- | -------------------- | ---- | ------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| `id`             | TEXT                 | no   | —                   | PK                                                       | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `beneficiary_id` | TEXT                 | no   | —                   | UK (compuesta); FK beneficiaries.id (RESTRICT)           | Beneficiario                                                     |
| `period_id`      | TEXT                 | no   | —                   | UK (compuesta); FK public.academic_periods.id (RESTRICT) | Periodo                                                          |
| `window_name`    | VARCHAR(50)          | no   | —                   | UK (compuesta)                                           | Nombre de la ventana del periodo (lógica)                        |
| `form_id`        | TEXT                 | no   | —                   | FK public.self_report_forms.id (RESTRICT)                | Versión del cuestionario                                         |
| `answers`        | JSONB                | sí   | —                   | —                                                        | Formato JSON antiguo (NULL en los nuevos)                        |
| `trend`          | enum SelfReportTrend | sí   | —                   | —                                                        | Tendencia                                                        |
| `submitted_at`   | TIMESTAMPTZ(3)       | no   | `CURRENT_TIMESTAMP` | —                                                        | Envío                                                            |

Índices: `self_reports_beneficiary_id_period_id_window_name_key` UNIQUE `(beneficiary_id, period_id, window_name)`.

### `condonation_plans`

Plan de condonación. Creada en `20261212190000_init`.

| Columna           | Tipo SQL                   | Nulo | Default             | Claves                                   | Descripción                                                      |
| ----------------- | -------------------------- | ---- | ------------------- | ---------------------------------------- | ---------------------------------------------------------------- |
| `id`              | TEXT                       | no   | —                   | PK                                       | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `beneficiary_id`  | TEXT                       | no   | —                   | FK beneficiaries.id (RESTRICT)           | Beneficiario                                                     |
| `period_id`       | TEXT                       | no   | —                   | FK public.academic_periods.id (RESTRICT) | Periodo                                                          |
| `modality`        | VARCHAR(100)               | no   | —                   | —                                        | Modalidad                                                        |
| `year`            | INTEGER                    | no   | —                   | —                                        | Año                                                              |
| `description`     | TEXT                       | sí   | —                   | —                                        | Observaciones (campo `observations` en Prisma)                   |
| `duration_value`  | DECIMAL(7,2)               | no   | —                   | —                                        | Duración                                                         |
| `duration_unit`   | enum DurationUnit          | no   | —                   | —                                        | Unidad                                                           |
| `intensity_hours` | DECIMAL(7,2)               | sí   | —                   | —                                        | Intensidad horaria                                               |
| `start_date`      | DATE                       | no   | —                   | —                                        | Inicio                                                           |
| `end_date`        | DATE                       | no   | —                   | —                                        | Fin                                                              |
| `status`          | enum CondonationPlanStatus | no   | `'DRAFT'`           | —                                        | Estado                                                           |
| `review_notes`    | TEXT                       | sí   | —                   | —                                        | Notas de revisión                                                |
| `version`         | INTEGER                    | no   | `1`                 | —                                        | Versión                                                          |
| `rejection_count` | INTEGER                    | no   | `0`                 | —                                        | Rechazos                                                         |
| `created_by_id`   | TEXT                       | no   | —                   | FK public.user.id (RESTRICT)             | Autor                                                            |
| `approved_by_id`  | TEXT                       | sí   | —                   | FK public.user.id (SET NULL)             | Aprobador                                                        |
| `approved_at`     | TIMESTAMPTZ(3)             | sí   | —                   | —                                        | Aprobación                                                       |
| `created_at`      | TIMESTAMPTZ(3)             | no   | `CURRENT_TIMESTAMP` | —                                        | Fecha de creación                                                |
| `updated_at`      | TIMESTAMPTZ(3)             | no   | —                   | —                                        | Fecha de última modificación                                     |
| `traffic_light`   | enum TrafficLight          | sí   | —                   | —                                        | Semáforo del resultado                                           |

Índices: `condonation_plans_beneficiary_id_period_id_idx` `(beneficiary_id, period_id)`; `condonation_plans_status_idx` `(status)`; `condonation_plans_created_by_id_idx` `(created_by_id)`.

Restricciones CHECK:

- `condonation_plans_dates_check`: `"end_date" >= "start_date"`
- `condonation_plans_duration_check`: `"duration_value" > 0`
- `condonation_plans_approval_check`: `"status" NOT IN ('APPROVED', 'IN_PROGRESS', 'REPORT_SUBMITTED', 'COMPLETED', 'PARTIAL', 'NOT_COMPLETED') OR ("approved_by_id" IS NOT NULL AND "approved_at" IS NOT NULL)`
- `condonation_plans_version_check`: `"version" >= 1` (declarada `NOT VALID`)
- `condonation_plans_rejection_count_check`: `"rejection_count" >= 0` (declarada `NOT VALID`)
- `condonation_plans_intensity_hours_check`: `"intensity_hours" IS NULL OR "intensity_hours" > 0` (declarada `NOT VALID`)
- `condonation_plans_rejected_check`: `"status" <> 'REJECTED' OR btrim(coalesce("review_notes", '')) <> ''` (declarada `NOT VALID`)
- `condonation_plans_traffic_light_check`: `("status" = 'COMPLETED' AND "traffic_light" = 'GREEN') OR ("status" = 'PARTIAL' AND "traffic_light" = 'YELLOW') OR ("status" = 'NOT_COMPLETED' AND "traffic_light" = 'RED') OR ("status" NOT IN ('COMPLETED', 'PARTIAL', 'NOT_COMPLETED') AND "traffic_light" IS NULL)`

### `condonation_plan_versions`

Instantáneas del plan. Creada en `20261212190000_init`.

| Columna           | Tipo SQL                   | Nulo | Default             | Claves                                            | Descripción                                                      |
| ----------------- | -------------------------- | ---- | ------------------- | ------------------------------------------------- | ---------------------------------------------------------------- |
| `id`              | TEXT                       | no   | —                   | PK                                                | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `plan_id`         | TEXT                       | no   | —                   | UK (compuesta); FK condonation_plans.id (CASCADE) | Plan                                                             |
| `version`         | INTEGER                    | no   | —                   | UK (compuesta)                                    | Versión                                                          |
| `content`         | JSONB                      | no   | —                   | —                                                 | Contenido (JSON)                                                 |
| `status`          | enum CondonationPlanStatus | no   | —                   | —                                                 | Estado                                                           |
| `comment`         | TEXT                       | sí   | —                   | —                                                 | Comentario                                                       |
| `submitted_by_id` | TEXT                       | no   | —                   | FK public.user.id (RESTRICT)                      | Autor                                                            |
| `submitted_at`    | TIMESTAMPTZ(3)             | no   | `CURRENT_TIMESTAMP` | —                                                 | Envío                                                            |

Índices: `condonation_plan_versions_plan_id_version_key` UNIQUE `(plan_id, version)`.

Restricciones CHECK:

- `condonation_plan_versions_version_check`: `"version" >= 1` (declarada `NOT VALID`)

### `plan_activities`

Actividades comprometidas. Creada en `20261212190000_init`.

| Columna           | Tipo SQL       | Nulo | Default             | Claves                                   | Descripción                                                      |
| ----------------- | -------------- | ---- | ------------------- | ---------------------------------------- | ---------------------------------------------------------------- |
| `id`              | TEXT           | no   | —                   | PK                                       | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `plan_id`         | TEXT           | no   | —                   | FK condonation_plans.id (CASCADE)        | Plan                                                             |
| `catalog_item_id` | TEXT           | no   | —                   | FK public.activity_catalog.id (RESTRICT) | Actividad del catálogo                                           |
| `description`     | TEXT           | sí   | —                   | —                                        | Descripción                                                      |
| `committed_hours` | DECIMAL(7,2)   | no   | —                   | —                                        | Horas comprometidas                                              |
| `created_at`      | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                                        | Fecha de creación                                                |
| `updated_at`      | TIMESTAMPTZ(3) | no   | —                   | —                                        | Fecha de última modificación                                     |

Índices: `plan_activities_plan_id_idx` `(plan_id)`.

Restricciones CHECK:

- `plan_activities_hours_check`: `"committed_hours" > 0`

### `activity_executions`

Ejecución real de actividades. Creada en `20261212190000_init`.

| Columna            | Tipo SQL       | Nulo | Default             | Claves                          | Descripción                                                      |
| ------------------ | -------------- | ---- | ------------------- | ------------------------------- | ---------------------------------------------------------------- |
| `id`               | TEXT           | no   | —                   | PK                              | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `plan_activity_id` | TEXT           | no   | —                   | FK plan_activities.id (CASCADE) | Actividad                                                        |
| `executed_on`      | DATE           | no   | —                   | —                               | Fecha                                                            |
| `hours`            | DECIMAL(7,2)   | no   | —                   | —                               | Horas                                                            |
| `description`      | TEXT           | sí   | —                   | —                               | Descripción                                                      |
| `created_at`       | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                               | Fecha de creación                                                |
| `updated_at`       | TIMESTAMPTZ(3) | no   | —                   | —                               | Fecha de última modificación                                     |

Índices: `activity_executions_plan_activity_id_idx` `(plan_activity_id)`.

Restricciones CHECK:

- `activity_executions_hours_check`: `"hours" > 0`

### `evidences`

Metadatos de archivos subidos. Creada en `20261212190000_init`.

| Columna                 | Tipo SQL            | Nulo | Default             | Claves                                   | Descripción                                                      |
| ----------------------- | ------------------- | ---- | ------------------- | ---------------------------------------- | ---------------------------------------------------------------- |
| `id`                    | TEXT                | no   | —                   | PK                                       | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `beneficiary_id`        | TEXT                | no   | —                   | FK beneficiaries.id (RESTRICT)           | Beneficiario                                                     |
| `period_id`             | TEXT                | no   | —                   | FK public.academic_periods.id (RESTRICT) | Periodo                                                          |
| `plan_id`               | TEXT                | sí   | —                   | FK condonation_plans.id (SET NULL)       | Plan                                                             |
| `activity_execution_id` | TEXT                | sí   | —                   | FK activity_executions.id (SET NULL)     | Ejecución                                                        |
| `tracking_record_id`    | TEXT                | sí   | —                   | FK tracking_records.id (SET NULL)        | Ficha                                                            |
| `interview_id`          | TEXT                | sí   | —                   | FK interviews.id (SET NULL)              | Entrevista                                                       |
| `evidence_type`         | VARCHAR(100)        | no   | —                   | —                                        | Tipo                                                             |
| `description`           | TEXT                | sí   | —                   | —                                        | Descripción                                                      |
| `file_path`             | TEXT                | no   | —                   | —                                        | Ruta en el almacenamiento (lógica)                               |
| `file_format`           | enum FileFormat     | no   | —                   | —                                        | Formato                                                          |
| `size_bytes`            | INTEGER             | no   | —                   | —                                        | Tamaño                                                           |
| `file_hash`             | VARCHAR(64)         | no   | —                   | —                                        | SHA-256                                                          |
| `version`               | INTEGER             | no   | `1`                 | —                                        | Versión                                                          |
| `previous_evidence_id`  | TEXT                | sí   | —                   | FK evidences.id (SET NULL)               | Versión anterior                                                 |
| `status`                | enum EvidenceStatus | no   | `'PENDING'`         | —                                        | Revisión                                                         |
| `review_comment`        | TEXT                | sí   | —                   | —                                        | Comentario                                                       |
| `reviewed_by_id`        | TEXT                | sí   | —                   | FK public.user.id (SET NULL)             | Revisor                                                          |
| `reviewed_at`           | TIMESTAMPTZ(3)      | sí   | —                   | —                                        | Fecha de revisión                                                |
| `uploaded_by_id`        | TEXT                | no   | —                   | FK public.user.id (RESTRICT)             | Quién subió                                                      |
| `uploaded_at`           | TIMESTAMPTZ(3)      | no   | `CURRENT_TIMESTAMP` | —                                        | Fecha de carga                                                   |

Índices: `evidences_beneficiary_id_period_id_idx` `(beneficiary_id, period_id)`; `evidences_status_idx` `(status)`; `evidences_plan_id_idx` `(plan_id)`; `evidences_activity_execution_id_idx` `(activity_execution_id)`; `evidences_tracking_record_id_idx` `(tracking_record_id)`; `evidences_interview_id_idx` `(interview_id)`.

Restricciones CHECK:

- `evidences_size_check`: `"size_bytes" > 0`
- `evidences_review_check`: `"status" <> 'REJECTED' OR "review_comment" IS NOT NULL`
- `evidences_version_check`: `"version" >= 1` (declarada `NOT VALID`)

### `risk_assessments`

Resultado del cálculo de riesgo (solo inserción por convención). Creada en `20261212190000_init`.

| Columna          | Tipo SQL           | Nulo | Default             | Claves                                   | Descripción                                                      |
| ---------------- | ------------------ | ---- | ------------------- | ---------------------------------------- | ---------------------------------------------------------------- |
| `id`             | TEXT               | no   | —                   | PK                                       | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `beneficiary_id` | TEXT               | no   | —                   | FK beneficiaries.id (RESTRICT)           | Beneficiario                                                     |
| `period_id`      | TEXT               | no   | —                   | FK public.academic_periods.id (RESTRICT) | Periodo                                                          |
| `dimension`      | enum RiskDimension | no   | —                   | —                                        | Dimensión                                                        |
| `level`          | enum RiskLevel     | no   | —                   | —                                        | Nivel                                                            |
| `score`          | DECIMAL(5,2)       | sí   | —                   | —                                        | Puntaje                                                          |
| `trend`          | enum RiskTrend     | sí   | —                   | —                                        | Tendencia                                                        |
| `applied_rules`  | JSONB              | no   | —                   | —                                        | Reglas aplicadas (JSON)                                          |
| `calculated_at`  | TIMESTAMPTZ(3)     | no   | `CURRENT_TIMESTAMP` | —                                        | Cálculo                                                          |

Índices: `risk_assessments_beneficiary_id_period_id_dimension_calcula_idx` `(beneficiary_id, period_id, dimension, calculated_at)`; `risk_assessments_level_idx` `(level)`.

### `alerts`

Alertas del sistema. Creada en `20261212190000_init`.

| Columna              | Tipo SQL            | Nulo | Default             | Claves                                       | Descripción                                                      |
| -------------------- | ------------------- | ---- | ------------------- | -------------------------------------------- | ---------------------------------------------------------------- |
| `id`                 | TEXT                | no   | —                   | PK                                           | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `beneficiary_id`     | TEXT                | no   | —                   | UK (parcial); FK beneficiaries.id (RESTRICT) | Beneficiario                                                     |
| `risk_assessment_id` | TEXT                | sí   | —                   | FK risk_assessments.id (SET NULL)            | Evaluación origen                                                |
| `alert_type`         | VARCHAR(100)        | no   | —                   | UK (parcial)                                 | Tipo (texto)                                                     |
| `reason`             | TEXT                | no   | —                   | —                                            | Motivo                                                           |
| `description`        | TEXT                | sí   | —                   | —                                            | Descripción                                                      |
| `status`             | enum FollowUpStatus | no   | `'OPEN'`            | —                                            | OPEN o CLOSED                                                    |
| `assignee_id`        | TEXT                | sí   | —                   | FK public.user.id (SET NULL)                 | Responsable                                                      |
| `due_date`           | DATE                | sí   | —                   | —                                            | Vencimiento                                                      |
| `closed_at`          | TIMESTAMPTZ(3)      | sí   | —                   | —                                            | Cierre                                                           |
| `closing_reason`     | TEXT                | sí   | —                   | —                                            | Motivo de cierre                                                 |
| `created_at`         | TIMESTAMPTZ(3)      | no   | `CURRENT_TIMESTAMP` | —                                            | Fecha de creación                                                |
| `updated_at`         | TIMESTAMPTZ(3)      | no   | —                   | —                                            | Fecha de última modificación                                     |
| `period_id`          | TEXT                | sí   | —                   | UK (parcial)                                 | Periodo de la causa (sin FK)                                     |
| `notified_at`        | TIMESTAMPTZ(3)      | sí   | —                   | —                                            | Aviso enviado; NULL = pendiente                                  |

Índices: `alerts_status_idx` `(status)`; `alerts_beneficiary_id_idx` `(beneficiary_id)`; `alerts_open_cause_key` UNIQUE `(beneficiary_id, alert_type, period_id)` `WHERE status = 'OPEN'`; `alerts_pending_notice_idx` `(created_at)` `WHERE notified_at IS NULL`.

Restricciones CHECK:

- `alerts_closing_check`: `"status" <> 'CLOSED' OR ("closed_at" IS NOT NULL AND "closing_reason" IS NOT NULL)`

### `tasks`

Tareas (usadas por planes de mejora de promoción). Creada en `20261212190000_init`.

| Columna          | Tipo SQL            | Nulo | Default             | Claves                         | Descripción                                                      |
| ---------------- | ------------------- | ---- | ------------------- | ------------------------------ | ---------------------------------------------------------------- |
| `id`             | TEXT                | no   | —                   | PK                             | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `beneficiary_id` | TEXT                | no   | —                   | FK beneficiaries.id (RESTRICT) | Beneficiario                                                     |
| `alert_id`       | TEXT                | sí   | —                   | FK alerts.id (SET NULL)        | Alerta                                                           |
| `task_type`      | VARCHAR(100)        | no   | —                   | —                              | Tipo                                                             |
| `description`    | TEXT                | no   | —                   | —                              | Descripción                                                      |
| `status`         | enum FollowUpStatus | no   | `'OPEN'`            | —                              | Estado                                                           |
| `assignee_id`    | TEXT                | no   | —                   | FK public.user.id (RESTRICT)   | Responsable                                                      |
| `created_by_id`  | TEXT                | no   | —                   | FK public.user.id (RESTRICT)   | Autor                                                            |
| `due_date`       | DATE                | sí   | —                   | —                              | Vencimiento                                                      |
| `closed_at`      | TIMESTAMPTZ(3)      | sí   | —                   | —                              | Cierre                                                           |
| `closing_reason` | TEXT                | sí   | —                   | —                              | Motivo de cierre                                                 |
| `created_at`     | TIMESTAMPTZ(3)      | no   | `CURRENT_TIMESTAMP` | —                              | Fecha de creación                                                |
| `updated_at`     | TIMESTAMPTZ(3)      | no   | —                   | —                              | Fecha de última modificación                                     |

Índices: `tasks_status_idx` `(status)`; `tasks_beneficiary_id_idx` `(beneficiary_id)`; `tasks_assignee_id_status_idx` `(assignee_id, status)`.

Restricciones CHECK:

- `tasks_closing_check`: `"status" <> 'CLOSED' OR ("closed_at" IS NOT NULL AND "closing_reason" IS NOT NULL)`

### `self_report_answers`

Respuestas de un autorreporte. Creada en `20261216100000_self_report_answers`.

| Columna          | Tipo SQL       | Nulo | Default             | Claves                                                                                                              | Descripción                                                      |
| ---------------- | -------------- | ---- | ------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `id`             | TEXT           | no   | —                   | PK                                                                                                                  | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `self_report_id` | TEXT           | no   | —                   | UK (compuesta); FK self_reports.id (RESTRICT)                                                                       | Autorreporte                                                     |
| `question_id`    | TEXT           | no   | —                   | UK (compuesta); FK public.self_report_questions.id (RESTRICT); FK public.self_report_options.question_id (RESTRICT) | Pregunta (public)                                                |
| `option_id`      | TEXT           | sí   | —                   | FK public.self_report_options.id (RESTRICT)                                                                         | Opción elegida (public)                                          |
| `answer_text`    | VARCHAR(1000)  | sí   | —                   | —                                                                                                                   | Texto libre                                                      |
| `created_at`     | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                                                                                                                   | Fecha de creación                                                |

Índices: `self_report_answers_question_id_idx` `(question_id)`; `self_report_answers_self_report_id_question_id_key` UNIQUE `(self_report_id, question_id)`.

Restricciones CHECK:

- `self_report_answers_option_or_text_check`: `("option_id" IS NOT NULL AND "answer_text" IS NULL) OR ("option_id" IS NULL AND "answer_text" IS NOT NULL AND btrim("answer_text") <> '')`

### `promotion_evaluations`

Propuesta de promoción por periodo. Creada en `20261218164139_promotion_evaluations_and_exceptions`.

| Columna                      | Tipo SQL                     | Nulo | Default             | Claves                                                   | Descripción                                                      |
| ---------------------------- | ---------------------------- | ---- | ------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| `id`                         | TEXT                         | no   | —                   | PK                                                       | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `beneficiary_id`             | TEXT                         | no   | —                   | UK (compuesta); FK beneficiaries.id (RESTRICT)           | Beneficiario                                                     |
| `period_id`                  | TEXT                         | no   | —                   | UK (compuesta); FK public.academic_periods.id (RESTRICT) | Periodo                                                          |
| `tracking_record_id`         | TEXT                         | sí   | —                   | UK; FK tracking_records.id (SET NULL)                    | Ficha                                                            |
| `current_semester`           | INTEGER                      | no   | —                   | —                                                        | Semestre evaluado                                                |
| `program_duration_semesters` | INTEGER                      | no   | —                   | —                                                        | Duración del programa                                            |
| `computed_classification`    | enum PromotionClassification | no   | —                   | —                                                        | Clasificación calculada                                          |
| `effective_classification`   | enum PromotionClassification | no   | —                   | —                                                        | Clasificación efectiva                                           |
| `evaluated_rules`            | JSONB                        | no   | —                   | —                                                        | Reglas (JSON)                                                    |
| `manual_adjustment_reason`   | TEXT                         | sí   | —                   | —                                                        | Motivo del ajuste                                                |
| `adjusted_by_id`             | TEXT                         | sí   | —                   | FK public.user.id (SET NULL)                             | Quién ajustó                                                     |
| `adjusted_at`                | TIMESTAMPTZ(3)               | sí   | —                   | —                                                        | Fecha de ajuste                                                  |
| `evaluated_at`               | TIMESTAMPTZ(3)               | no   | `CURRENT_TIMESTAMP` | —                                                        | Fecha de evaluación                                              |
| `updated_at`                 | TIMESTAMPTZ(3)               | no   | —                   | —                                                        | Fecha de última modificación                                     |

Índices: `promotion_evaluations_tracking_record_id_key` UNIQUE `(tracking_record_id)`; `promotion_evaluations_period_id_effective_classification_idx` `(period_id, effective_classification)`; `promotion_evaluations_beneficiary_id_period_id_key` UNIQUE `(beneficiary_id, period_id)`.

Restricciones CHECK:

- `promotion_evaluations_semester_check`: `"current_semester" >= 1 AND "program_duration_semesters" >= 1`
- `promotion_evaluations_adjustment_reason_check`: `("effective_classification" = "computed_classification" AND "adjusted_by_id" IS NULL) OR btrim(coalesce("manual_adjustment_reason", '')) <> ''`

### `promotion_exceptions`

Solicitudes de excepción de promoción. Creada en `20261218164139_promotion_evaluations_and_exceptions`.

| Columna           | Tipo SQL                      | Nulo | Default             | Claves                                                   | Descripción                                                      |
| ----------------- | ----------------------------- | ---- | ------------------- | -------------------------------------------------------- | ---------------------------------------------------------------- |
| `id`              | TEXT                          | no   | —                   | PK                                                       | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `evaluation_id`   | TEXT                          | no   | —                   | UK; FK promotion_evaluations.id (RESTRICT)               | Evaluación                                                       |
| `beneficiary_id`  | TEXT                          | no   | —                   | UK (compuesta); FK beneficiaries.id (RESTRICT)           | Beneficiario                                                     |
| `period_id`       | TEXT                          | no   | —                   | UK (compuesta); FK public.academic_periods.id (RESTRICT) | Periodo                                                          |
| `reason`          | TEXT                          | no   | —                   | —                                                        | Motivo                                                           |
| `status`          | enum PromotionExceptionStatus | no   | `'PENDING'`         | —                                                        | PENDING, APPROVED, REJECTED                                      |
| `requested_by_id` | TEXT                          | no   | —                   | FK public.user.id (RESTRICT)                             | Solicitante                                                      |
| `requested_at`    | TIMESTAMPTZ(3)                | no   | `CURRENT_TIMESTAMP` | —                                                        | Fecha de solicitud                                               |
| `reviewed_by_id`  | TEXT                          | sí   | —                   | FK public.user.id (SET NULL)                             | Revisor                                                          |
| `reviewed_at`     | TIMESTAMPTZ(3)                | sí   | —                   | —                                                        | Fecha de revisión                                                |
| `review_comment`  | TEXT                          | sí   | —                   | —                                                        | Comentario                                                       |
| `created_at`      | TIMESTAMPTZ(3)                | no   | `CURRENT_TIMESTAMP` | —                                                        | Fecha de creación                                                |
| `updated_at`      | TIMESTAMPTZ(3)                | no   | —                   | —                                                        | Fecha de última modificación                                     |

Índices: `promotion_exceptions_evaluation_id_key` UNIQUE `(evaluation_id)`; `promotion_exceptions_period_id_status_idx` `(period_id, status)`; `promotion_exceptions_beneficiary_id_period_id_key` UNIQUE `(beneficiary_id, period_id)`.

Restricciones CHECK:

- `promotion_exceptions_reason_check`: `btrim(coalesce("reason", '')) <> ''`
- `promotion_exceptions_review_check`: `"status" = 'PENDING' OR ("reviewed_by_id" IS NOT NULL AND "reviewed_at" IS NOT NULL)`
- `promotion_exceptions_rejected_comment_check`: `"status" <> 'REJECTED' OR btrim(coalesce("review_comment", '')) <> ''`

### `wellbeing_frequencies`

Meses entre seguimientos de bienestar de una ficha. Creada en `20261221140000_wellbeing_frequency`.

| Columna              | Tipo SQL | Nulo | Default | Claves                               | Descripción  |
| -------------------- | -------- | ---- | ------- | ------------------------------------ | ------------ |
| `tracking_record_id` | TEXT     | no   | —       | PK; FK tracking_records.id (CASCADE) | Ficha        |
| `months`             | INTEGER  | no   | —       | —                                    | Meses (1-12) |

Restricciones CHECK:

- `wellbeing_frequencies_months_check`: `months BETWEEN 1 AND 12`

### `alert_history`

Motivos que ha tenido una alerta. Creada en `20261221190000_alert_followup`.

| Columna              | Tipo SQL       | Nulo | Default                   | Claves                            | Descripción                                                      |
| -------------------- | -------------- | ---- | ------------------------- | --------------------------------- | ---------------------------------------------------------------- |
| `id`                 | TEXT           | no   | `gen_random_uuid()::text` | PK                                | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `alert_id`           | TEXT           | no   | —                         | FK alerts.id (CASCADE)            | Alerta                                                           |
| `risk_assessment_id` | TEXT           | sí   | —                         | FK risk_assessments.id (SET NULL) | Evaluación                                                       |
| `level`              | TEXT           | sí   | —                         | —                                 | Nivel (texto)                                                    |
| `reason`             | TEXT           | no   | —                         | —                                 | Motivo                                                           |
| `created_at`         | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP`       | —                                 | Fecha de creación                                                |

Índices: `alert_history_alert_id_created_at_idx` `(alert_id, created_at)`; `alert_history_risk_assessment_id_idx` `(risk_assessment_id)`.

### `alert_actions`

Acciones de seguimiento de una alerta. Creada en `20261221190000_alert_followup`.

| Columna         | Tipo SQL            | Nulo | Default                   | Claves                  | Descripción                                                      |
| --------------- | ------------------- | ---- | ------------------------- | ----------------------- | ---------------------------------------------------------------- |
| `id`            | TEXT                | no   | `gen_random_uuid()::text` | PK                      | Identificador (UUID en texto, generado por la aplicación/Prisma) |
| `alert_id`      | TEXT                | no   | —                         | FK alerts.id (RESTRICT) | Alerta                                                           |
| `description`   | TEXT                | no   | —                         | —                       | Descripción                                                      |
| `assignee_id`   | TEXT                | sí   | —                         | —                       | Responsable (sin FK)                                             |
| `due_date`      | DATE                | sí   | —                         | —                       | Vencimiento                                                      |
| `status`        | enum FollowUpStatus | no   | `'OPEN'`                  | —                       | Estado                                                           |
| `created_by_id` | TEXT                | no   | —                         | —                       | Autor (sin FK)                                                   |
| `completed_at`  | TIMESTAMPTZ(3)      | sí   | —                         | —                       | Completada                                                       |
| `created_at`    | TIMESTAMPTZ(3)      | no   | `CURRENT_TIMESTAMP`       | —                       | Fecha de creación                                                |
| `updated_at`    | TIMESTAMPTZ(3)      | no   | `CURRENT_TIMESTAMP`       | —                       | Fecha de última modificación                                     |

Índices: `alert_actions_alert_id_idx` `(alert_id)`; `alert_actions_status_due_date_idx` `(status, due_date)`.

### `self_report_reminders`

Recordatorios de autorreporte ya enviados. Creada en `20261221190000_alert_followup`.

| Columna          | Tipo SQL       | Nulo | Default             | Claves                            | Descripción       |
| ---------------- | -------------- | ---- | ------------------- | --------------------------------- | ----------------- |
| `beneficiary_id` | TEXT           | no   | —                   | PK; FK beneficiaries.id (CASCADE) | Beneficiario      |
| `period_id`      | TEXT           | no   | —                   | PK                                | Periodo (sin FK)  |
| `window_name`    | VARCHAR(50)    | no   | —                   | PK                                | Ventana           |
| `kind`           | VARCHAR(10)    | no   | —                   | PK                                | OPENING o CLOSING |
| `sent_at`        | TIMESTAMPTZ(3) | no   | `CURRENT_TIMESTAMP` | —                                 | Envío             |

PK compuesta: `(beneficiary_id, period_id, window_name, kind)`.
