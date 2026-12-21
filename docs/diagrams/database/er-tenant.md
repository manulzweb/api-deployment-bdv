# Diagrama entidad-relación: esquemas de IES (`ies_*`)

> Rama `feature/mvp-pendientes`, commit `1fb824f59b169f6f4a853d5e63c681632dc1bb45`. Fuente: migraciones SQL en `app/prisma/` (contrastadas con los `schema.prisma`).

Notación: línea continua = clave foránea real (la etiqueta indica columna y acción `ON DELETE`); línea discontinua = referencia lógica sin FK (etiqueta `logica`). Las entidades sin atributos pertenecen a otro diagrama (o, con prefijo `public_`, al esquema `public`). `UK` marca solo unicidad de una columna; las compuestas están en el [diccionario](../../database/data-dictionary.md).

El mismo conjunto de tablas existe en cada esquema de IES. Las FK hacia `public_*` son reales (cruzan de esquema) y se crean en el SQL de las migraciones de inquilino, fuera del `schema.prisma`.

## Beneficiarios y promoción

```mermaid
erDiagram
    beneficiaries {
        text id PK
        varchar_150 full_name
        varchar_30 document_number UK
        varchar_254 email
        varchar_16 phone
        varchar_200 origin_school
        text program_id FK
        integer current_semester
        date admission_date
        integer cohort_year
        BeneficiaryStatus status
        timestamptz_3 created_at
        timestamptz_3 updated_at
        BeneficiarySex sex
    }
    beneficiary_status_history {
        text id PK
        text beneficiary_id FK
        BeneficiaryStatus previous_status
        BeneficiaryStatus new_status
        text reason
        date effective_date
        text changed_by_id FK
        timestamptz_3 created_at
    }
    promotions {
        text id PK
        text beneficiary_id FK
        text period_id FK
        text tracking_record_id FK, UK
        integer previous_semester
        integer new_semester
        PromotionResult result
        jsonb evaluated_rules
        text notes
        text registered_by_id FK
        text approved_by_id FK
        timestamptz_3 created_at
    }
    promotion_evaluations {
        text id PK
        text beneficiary_id FK
        text period_id FK
        text tracking_record_id FK, UK
        integer current_semester
        integer program_duration_semesters
        PromotionClassification computed_classification
        PromotionClassification effective_classification
        jsonb evaluated_rules
        text manual_adjustment_reason
        text adjusted_by_id FK
        timestamptz_3 adjusted_at
        timestamptz_3 evaluated_at
        timestamptz_3 updated_at
    }
    promotion_exceptions {
        text id PK
        text evaluation_id FK, UK
        text beneficiary_id FK
        text period_id FK
        text reason
        PromotionExceptionStatus status
        text requested_by_id FK
        timestamptz_3 requested_at
        text reviewed_by_id FK
        timestamptz_3 reviewed_at
        text review_comment
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    public_academic_periods
    public_programs
    public_user
    tracking_records
    public_programs ||--o{ beneficiaries : "program_id RESTRICT"
    beneficiaries ||--o{ beneficiary_status_history : "beneficiary_id RESTRICT"
    public_user ||--o{ beneficiary_status_history : "changed_by_id RESTRICT"
    beneficiaries ||--o{ promotions : "beneficiary_id RESTRICT"
    tracking_records |o--o| promotions : "tracking_record_id SET NULL"
    public_academic_periods ||--o{ promotions : "period_id RESTRICT"
    public_user ||--o{ promotions : "registered_by_id RESTRICT"
    public_user |o--o{ promotions : "approved_by_id SET NULL"
    beneficiaries ||--o{ promotion_evaluations : "beneficiary_id RESTRICT"
    tracking_records |o--o| promotion_evaluations : "tracking_record_id SET NULL"
    public_academic_periods ||--o{ promotion_evaluations : "period_id RESTRICT"
    public_user |o--o{ promotion_evaluations : "adjusted_by_id SET NULL"
    promotion_evaluations ||--o| promotion_exceptions : "evaluation_id RESTRICT"
    beneficiaries ||--o{ promotion_exceptions : "beneficiary_id RESTRICT"
    public_academic_periods ||--o{ promotion_exceptions : "period_id RESTRICT"
    public_user ||--o{ promotion_exceptions : "requested_by_id RESTRICT"
    public_user |o--o{ promotion_exceptions : "reviewed_by_id SET NULL"
```

## Seguimiento académico y bienestar

```mermaid
erDiagram
    tracking_records {
        text id PK
        text beneficiary_id FK
        text period_id FK
        text program_id FK
        integer semester
        text version_id FK
        decimal_5_2 estimated_grade
        decimal_5_2 final_grade
        decimal_5_2 normalized_grade
        AcademicStatus academic_status
        decimal_5_2 attendance_pct
        integer failed_subjects
        text merits
        text observations
        text recommendations
        text return_comment
        TrackingRecordStatus status
        timestamptz_3 closed_at
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    cutoff_grades {
        text id PK
        text tracking_record_id FK
        text component_id FK
        decimal_5_2 grade
        decimal_5_2 cumulative_grade
        decimal_5_2 progress_pct
        date graded_on
        boolean not_graded
        text not_graded_reason
        text notes
        CutoffGradeStatus status
        text registered_by_id FK
        timestamptz_3 submitted_at
        timestamptz_3 created_at
        timestamptz_3 updated_at
        text correction_reason
    }
    subject_records {
        text id PK
        text tracking_record_id FK
        varchar_200 name
        integer credits
        decimal_5_2 grade
        SubjectStatus status
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    english_records {
        text id PK
        text tracking_record_id FK, UK
        boolean applies
        decimal_5_2 grade
        boolean passed
        varchar_10 language_level
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    wellbeing_indicators {
        text id PK
        text tracking_record_id FK
        WellbeingDimension dimension
        varchar_100 indicator
        text value
        text notes
        timestamptz_3 created_at
        timestamptz_3 updated_at
        WellbeingScale scale
        text registered_by_id FK
        text updated_by_id FK
        integer cycle
    }
    wellbeing_frequencies {
        text tracking_record_id PK, FK
        integer months
    }
    beneficiaries
    public_academic_periods
    public_grading_model_components
    public_grading_model_versions
    public_programs
    public_user
    beneficiaries ||--o{ tracking_records : "beneficiary_id RESTRICT"
    public_academic_periods ||--o{ tracking_records : "period_id RESTRICT"
    public_programs ||--o{ tracking_records : "program_id RESTRICT"
    public_grading_model_versions ||--o{ tracking_records : "version_id RESTRICT"
    tracking_records ||--o{ cutoff_grades : "tracking_record_id CASCADE"
    public_grading_model_components ||--o{ cutoff_grades : "component_id RESTRICT"
    public_user |o--o{ cutoff_grades : "registered_by_id SET NULL"
    tracking_records ||--o{ subject_records : "tracking_record_id CASCADE"
    tracking_records ||--o| english_records : "tracking_record_id CASCADE"
    tracking_records ||--o{ wellbeing_indicators : "tracking_record_id CASCADE"
    public_user |o--o{ wellbeing_indicators : "registered_by_id SET NULL"
    public_user |o--o{ wellbeing_indicators : "updated_by_id SET NULL"
    tracking_records ||--o| wellbeing_frequencies : "tracking_record_id CASCADE"
```

## Entrevistas y autorreportes

```mermaid
erDiagram
    interviews {
        text id PK
        text beneficiary_id FK
        text period_id FK
        IntervieweeRole interviewee_role
        text purpose
        text content
        date interview_date
        text registered_by_id FK
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    self_reports {
        text id PK
        text beneficiary_id FK
        text period_id FK
        varchar_50 window_name
        text form_id FK
        jsonb answers
        SelfReportTrend trend
        timestamptz_3 submitted_at
    }
    self_report_answers {
        text id PK
        text self_report_id FK
        text question_id FK
        text option_id FK
        varchar_1000 answer_text
        timestamptz_3 created_at
    }
    self_report_reminders {
        text beneficiary_id PK, FK
        text period_id PK
        varchar_50 window_name PK
        varchar_10 kind PK
        timestamptz_3 sent_at
    }
    beneficiaries
    public_academic_periods
    public_self_report_forms
    public_self_report_options
    public_self_report_questions
    public_user
    beneficiaries ||--o{ interviews : "beneficiary_id RESTRICT"
    public_academic_periods ||--o{ interviews : "period_id RESTRICT"
    public_user ||--o{ interviews : "registered_by_id RESTRICT"
    beneficiaries ||--o{ self_reports : "beneficiary_id RESTRICT"
    public_academic_periods ||--o{ self_reports : "period_id RESTRICT"
    public_self_report_forms ||--o{ self_reports : "form_id RESTRICT"
    self_reports ||--o{ self_report_answers : "self_report_id RESTRICT"
    public_self_report_questions ||--o{ self_report_answers : "question_id RESTRICT"
    public_self_report_options |o--o{ self_report_answers : "question_id,option_id RESTRICT"
    beneficiaries ||--o{ self_report_reminders : "beneficiary_id CASCADE"
    public_academic_periods ||..o{ self_report_reminders : "logica period_id"
```

## Condonación y evidencias

```mermaid
erDiagram
    condonation_plans {
        text id PK
        text beneficiary_id FK
        text period_id FK
        varchar_100 modality
        integer year
        text description
        decimal_7_2 duration_value
        DurationUnit duration_unit
        decimal_7_2 intensity_hours
        date start_date
        date end_date
        CondonationPlanStatus status
        text review_notes
        integer version
        integer rejection_count
        text created_by_id FK
        text approved_by_id FK
        timestamptz_3 approved_at
        timestamptz_3 created_at
        timestamptz_3 updated_at
        TrafficLight traffic_light
    }
    condonation_plan_versions {
        text id PK
        text plan_id FK
        integer version
        jsonb content
        CondonationPlanStatus status
        text comment
        text submitted_by_id FK
        timestamptz_3 submitted_at
    }
    plan_activities {
        text id PK
        text plan_id FK
        text catalog_item_id FK
        text description
        decimal_7_2 committed_hours
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    activity_executions {
        text id PK
        text plan_activity_id FK
        date executed_on
        decimal_7_2 hours
        text description
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    evidences {
        text id PK
        text beneficiary_id FK
        text period_id FK
        text plan_id FK
        text activity_execution_id FK
        text tracking_record_id FK
        text interview_id FK
        varchar_100 evidence_type
        text description
        text file_path
        FileFormat file_format
        integer size_bytes
        varchar_64 file_hash
        integer version
        text previous_evidence_id FK
        EvidenceStatus status
        text review_comment
        text reviewed_by_id FK
        timestamptz_3 reviewed_at
        text uploaded_by_id FK
        timestamptz_3 uploaded_at
    }
    beneficiaries
    interviews
    public_academic_periods
    public_activity_catalog
    public_user
    tracking_records
    beneficiaries ||--o{ condonation_plans : "beneficiary_id RESTRICT"
    public_academic_periods ||--o{ condonation_plans : "period_id RESTRICT"
    public_user ||--o{ condonation_plans : "created_by_id RESTRICT"
    public_user |o--o{ condonation_plans : "approved_by_id SET NULL"
    condonation_plans ||--o{ condonation_plan_versions : "plan_id CASCADE"
    public_user ||--o{ condonation_plan_versions : "submitted_by_id RESTRICT"
    condonation_plans ||--o{ plan_activities : "plan_id CASCADE"
    public_activity_catalog ||--o{ plan_activities : "catalog_item_id RESTRICT"
    plan_activities ||--o{ activity_executions : "plan_activity_id CASCADE"
    beneficiaries ||--o{ evidences : "beneficiary_id RESTRICT"
    condonation_plans |o--o{ evidences : "plan_id SET NULL"
    activity_executions |o--o{ evidences : "activity_execution_id SET NULL"
    tracking_records |o--o{ evidences : "tracking_record_id SET NULL"
    interviews |o--o{ evidences : "interview_id SET NULL"
    evidences |o--o{ evidences : "previous_evidence_id SET NULL"
    public_academic_periods ||--o{ evidences : "period_id RESTRICT"
    public_user |o--o{ evidences : "reviewed_by_id SET NULL"
    public_user ||--o{ evidences : "uploaded_by_id RESTRICT"
```

## Riesgo, alertas y tareas

```mermaid
erDiagram
    risk_assessments {
        text id PK
        text beneficiary_id FK
        text period_id FK
        RiskDimension dimension
        RiskLevel level
        decimal_5_2 score
        RiskTrend trend
        jsonb applied_rules
        timestamptz_3 calculated_at
    }
    alerts {
        text id PK
        text beneficiary_id FK
        text risk_assessment_id FK
        varchar_100 alert_type
        text reason
        text description
        FollowUpStatus status
        text assignee_id FK
        date due_date
        timestamptz_3 closed_at
        text closing_reason
        timestamptz_3 created_at
        timestamptz_3 updated_at
        text period_id
        timestamptz_3 notified_at
    }
    alert_history {
        text id PK
        text alert_id FK
        text risk_assessment_id FK
        text level
        text reason
        timestamptz_3 created_at
    }
    alert_actions {
        text id PK
        text alert_id FK
        text description
        text assignee_id
        date due_date
        FollowUpStatus status
        text created_by_id
        timestamptz_3 completed_at
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    tasks {
        text id PK
        text beneficiary_id FK
        text alert_id FK
        varchar_100 task_type
        text description
        FollowUpStatus status
        text assignee_id FK
        text created_by_id FK
        date due_date
        timestamptz_3 closed_at
        text closing_reason
        timestamptz_3 created_at
        timestamptz_3 updated_at
    }
    beneficiaries
    public_academic_periods
    public_user
    beneficiaries ||--o{ risk_assessments : "beneficiary_id RESTRICT"
    public_academic_periods ||--o{ risk_assessments : "period_id RESTRICT"
    beneficiaries ||--o{ alerts : "beneficiary_id RESTRICT"
    risk_assessments |o--o{ alerts : "risk_assessment_id SET NULL"
    public_user |o--o{ alerts : "assignee_id SET NULL"
    alerts ||--o{ alert_history : "alert_id CASCADE"
    risk_assessments |o--o{ alert_history : "risk_assessment_id SET NULL"
    alerts ||--o{ alert_actions : "alert_id RESTRICT"
    beneficiaries ||--o{ tasks : "beneficiary_id RESTRICT"
    alerts |o--o{ tasks : "alert_id SET NULL"
    public_user ||--o{ tasks : "assignee_id RESTRICT"
    public_user ||--o{ tasks : "created_by_id RESTRICT"
    public_academic_periods |o..o{ alerts : "logica period_id"
    public_user |o..o{ alert_actions : "logica assignee_id"
    public_user ||..o{ alert_actions : "logica created_by_id"
```
