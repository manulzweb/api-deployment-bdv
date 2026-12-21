# Diagrama entidad-relación: esquema `public`

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Fuente: migraciones SQL en `app/prisma/` (contrastadas con los `schema.prisma`).

Notación: línea continua = clave foránea real (la etiqueta indica columna y acción `ON DELETE`); línea discontinua = referencia lógica sin FK (etiqueta `logica`). Las entidades sin atributos pertenecen a otro diagrama (o, con prefijo `public_`, al esquema `public`). `UK` marca solo unicidad de una columna; las compuestas están en el [diccionario](../../database/data-dictionary.md).

`public_tenant_beneficiaries` representa la tabla `beneficiaries` de cada esquema de IES.

## Identidad, sesiones y auditoría

```mermaid
erDiagram
    user {
        text id PK
        text name
        text email UK
        boolean emailVerified
        text image
        timestamp_3 createdAt
        timestamp_3 updatedAt
        text role
        text iesId FK
        text studentId FK, UK
        text status
    }
    session {
        text id PK
        timestamp_3 expiresAt
        text token UK
        timestamp_3 createdAt
        timestamp_3 updatedAt
        text ipAddress
        text userAgent
        text userId FK
    }
    account {
        text id PK
        text accountId
        text providerId
        text userId FK
        text accessToken
        text refreshToken
        text idToken
        timestamp_3 accessTokenExpiresAt
        timestamp_3 refreshTokenExpiresAt
        text scope
        text password
        timestamp_3 createdAt
        timestamp_3 updatedAt
    }
    verification {
        text id PK
        text identifier
        text value
        timestamp_3 expiresAt
        timestamp_3 createdAt
        timestamp_3 updatedAt
    }
    jwks {
        text id PK
        text publicKey
        text privateKey
        timestamp_3 createdAt
        timestamp_3 expiresAt
        text alg
        text crv
    }
    audit_logs {
        text id PK
        text user_id
        text user_role
        text ies_id
        AuditAction action
        text entity
        text entity_id
        text student_id
        jsonb old_value
        jsonb new_value
        text reason
        text source_ip
        timestamp_3 created_at
    }
    report_exports {
        text id PK
        text owner_id FK, UK
        text owner_role
        jsonb filters
        text status
        timestamptz created_at
        timestamptz started_at
        timestamptz finished_at
        integer row_count
        bytea file_data
        text lease_id
        integer attempts
        timestamptz available_at
    }
    beneficiary_index
    ies
    ies |o--o{ user : "iesId RESTRICT"
    beneficiary_index |o--o| user : "studentId RESTRICT"
    user ||--o{ session : "userId CASCADE"
    user ||--o{ account : "userId CASCADE"
    user ||--o{ report_exports : "owner_id CASCADE"
    user |o..o{ audit_logs : "logica user_id"
    user |o..o{ verification : "logica value"
    ies |o..o{ audit_logs : "logica ies_id"
```

## Instituciones, programas y periodos

```mermaid
erDiagram
    ies {
        text id PK
        varchar_200 name
        varchar_30 tax_id UK
        jsonb contact_info
        IesStatus status
        timestamptz_3 created_at
        timestamptz_3 updated_at
        boolean delegates_grading_model
        varchar_63 schema_name UK
    }
    programs {
        text id PK
        text ies_id FK
        varchar_200 name
        integer duration_semesters
        ProgramSchedule schedule
        boolean active
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    academic_periods {
        text id PK
        varchar_30 code UK
        timestamptz_3 start_date
        timestamptz_3 end_date
        timestamptz_3 grade_deadline
        jsonb grade_cutoff_windows
        jsonb self_report_windows
        PeriodStatus status
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    period_ies_configs {
        text id PK
        text period_id FK
        text ies_id FK
        timestamptz_3 extended_deadline
        text extension_reason
        boolean closed
        timestamptz_3 closed_at
        text closing_reason
        timestamptz_3 created_at
        timestamptz_3 updated_at
        timestamptz_3 closure_requested_at
        text closure_requested_by_id FK
        text closure_request_reason
    }
    beneficiary_index {
        varchar_30 document_number PK
        text ies_id FK
        text beneficiary_id UK
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    user
    ies ||--o{ programs : "ies_id RESTRICT"
    academic_periods ||--o{ period_ies_configs : "period_id RESTRICT"
    ies ||--o{ period_ies_configs : "ies_id RESTRICT"
    user |o--o{ period_ies_configs : "closure_requested_by_id RESTRICT"
    ies ||--o{ beneficiary_index : "ies_id RESTRICT"
    public_tenant_beneficiaries ||..|| beneficiary_index : "logica beneficiary_id (trigger)"
```

## Modelos de calificación y reglas

```mermaid
erDiagram
    grading_models {
        text id PK
        varchar_50 code UK
        varchar_200 name
        GradingModelType model_type
        boolean active
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    grading_model_versions {
        text id PK
        text grading_model_id FK
        integer version
        text source_version_id FK
        decimal_5_2 scale_min
        decimal_5_2 scale_max
        integer decimals
        decimal_5_2 passing_grade
        decimal_5_2 risk_threshold
        Periodicity periodicity
        boolean tracks_attendance
        decimal_5_2 min_attendance_pct
        EnglishMode english_mode
        decimal_5_2 english_passing_grade
        boolean tracks_merits
        boolean tracks_failed_subjects
        integer max_failed_subjects
        GradingModelVersionStatus status
        text published_by_id FK
        timestamptz_3 published_at
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    single_grade_configs {
        text version_id PK, FK
        SingleGradeMode mode
        integer grade_count
        AverageType average_type
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    cutoff_configs {
        text version_id PK, FK
        integer cutoff_count
        CutoffGradeType grade_type
        boolean project_progress
        MissingCutoffPolicy missing_cutoff_policy
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    grading_model_components {
        text id PK
        text version_id FK
        integer position
        varchar_100 name
        decimal_5_2 weight_pct
        boolean required
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    ies_grading_models {
        text id PK
        text ies_id FK
        text program_id FK
        text version_id FK
        text from_period_id FK
        text to_period_id FK
        text reason
        text registered_by_id FK
        timestamptz_3 registered_at
    }
    promotion_rules {
        text id PK
        text version_id FK
        varchar_100 indicator
        varchar_10 operator
        decimal_7_2 value
        boolean blocking
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    risk_rules {
        text id PK
        text version_id FK
        RiskDimension dimension
        varchar_100 indicator
        varchar_10 operator
        decimal_7_2 value
        RiskLevel level
        decimal_5_2 weight
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    academic_periods
    ies
    programs
    user
    grading_models ||--o{ grading_model_versions : "grading_model_id RESTRICT"
    grading_model_versions |o--o{ grading_model_versions : "source_version_id SET NULL"
    user |o--o{ grading_model_versions : "published_by_id SET NULL"
    grading_model_versions ||--o| single_grade_configs : "version_id CASCADE"
    grading_model_versions ||--o| cutoff_configs : "version_id CASCADE"
    grading_model_versions ||--o{ grading_model_components : "version_id CASCADE"
    ies ||--o{ ies_grading_models : "ies_id RESTRICT"
    programs |o--o{ ies_grading_models : "program_id SET NULL"
    grading_model_versions ||--o{ ies_grading_models : "version_id RESTRICT"
    academic_periods ||--o{ ies_grading_models : "from_period_id RESTRICT"
    academic_periods |o--o{ ies_grading_models : "to_period_id SET NULL"
    user ||--o{ ies_grading_models : "registered_by_id RESTRICT"
    grading_model_versions |o--o{ promotion_rules : "version_id SET NULL"
    grading_model_versions |o--o{ risk_rules : "version_id SET NULL"
```

## Riesgo y catálogos

```mermaid
erDiagram
    risk_policies {
        text scope PK
        text ies_id FK, UK
        jsonb settings
        timestamptz_3 updated_at
    }
    risk_jobs {
        text ies_id PK
        text beneficiary_id PK
        text period_id PK
        uuid revision
        boolean is_final
        timestamptz_3 available_at
        integer attempts
        text last_error
        timestamptz_3 failed_at
    }
    self_report_forms {
        text id PK
        integer version UK
        jsonb questions
        boolean active
        timestamptz_3 created_at
        jsonb trend_bands
    }
    self_report_questions {
        text id PK
        varchar_20 code UK
        varchar_500 text
        SelfReportResponseType response_type
        boolean required
        boolean scored
        integer display_order UK
        text condition_option_id FK
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    self_report_options {
        text id PK
        text question_id FK
        varchar_100 label
        varchar_50 value
        decimal_5_2 score
        integer display_order
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    activity_catalog {
        text id PK
        varchar_200 name UK
        boolean is_other
        boolean active
        timestamptz_3 created_at
    }
    ies
    ies |o--o| risk_policies : "ies_id CASCADE"
    self_report_options |o--o{ self_report_questions : "condition_option_id RESTRICT"
    self_report_questions ||--o{ self_report_options : "question_id RESTRICT"
    ies ||..o{ risk_jobs : "logica ies_id"
    academic_periods ||..o{ risk_jobs : "logica period_id"
    public_tenant_beneficiaries ||..o{ risk_jobs : "logica beneficiary_id"
```
