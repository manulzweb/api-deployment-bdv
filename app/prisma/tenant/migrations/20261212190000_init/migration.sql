-- Tables of ONE IES schema. Prisma runs this migration with search_path set to
-- that schema (TENANT_SCHEMA), so unqualified names land there.
-- CreateEnum
CREATE TYPE "RiskDimension" AS ENUM ('ACADEMIC', 'WELLBEING', 'LIFE_PROJECT', 'CONDONATION', 'OVERALL');

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('NO_DATA', 'MINIMAL', 'LOW', 'MODERATE', 'HIGH');

-- CreateEnum
CREATE TYPE "BeneficiaryStatus" AS ENUM ('ACTIVE', 'DEFERRED', 'SUSPENDED', 'BENEFIT_LOST', 'WITHDRAWN', 'GRADUATED', 'CONDONED');

-- CreateEnum
CREATE TYPE "PromotionResult" AS ENUM ('PROMOTED', 'NOT_PROMOTED', 'EXCEPTION_APPROVED');

-- CreateEnum
CREATE TYPE "AcademicStatus" AS ENUM ('PASSED', 'FAILED', 'AT_RISK');

-- CreateEnum
CREATE TYPE "TrackingRecordStatus" AS ENUM ('OPEN', 'CLOSURE_REQUESTED', 'CORRECTION_PENDING', 'CLOSED');

-- CreateEnum
CREATE TYPE "CutoffGradeStatus" AS ENUM ('DRAFT', 'SUBMITTED');

-- CreateEnum
CREATE TYPE "SubjectStatus" AS ENUM ('IN_PROGRESS', 'PASSED', 'FAILED', 'CANCELLED', 'VALIDATED');

-- CreateEnum
CREATE TYPE "WellbeingDimension" AS ENUM ('WELLBEING', 'LIFE_PROJECT');

-- CreateEnum
CREATE TYPE "IntervieweeRole" AS ENUM ('STAFF', 'TEACHER', 'DIRECTOR', 'GUARDIAN');

-- CreateEnum
CREATE TYPE "SelfReportTrend" AS ENUM ('VERY_POSITIVE', 'POSITIVE', 'NEUTRAL', 'ON_ALERT');

-- CreateEnum
CREATE TYPE "CondonationPlanStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'IN_PROGRESS', 'REPORT_SUBMITTED', 'COMPLETED', 'PARTIAL', 'NOT_COMPLETED');

-- CreateEnum
CREATE TYPE "DurationUnit" AS ENUM ('HOURS', 'DAYS', 'WEEKS', 'MONTHS');

-- CreateEnum
CREATE TYPE "FileFormat" AS ENUM ('PDF', 'WORD', 'EXCEL', 'JPG', 'PNG');

-- CreateEnum
CREATE TYPE "EvidenceStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RiskTrend" AS ENUM ('IMPROVING', 'STABLE', 'WORSENING');

-- CreateEnum
CREATE TYPE "FollowUpStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateTable
CREATE TABLE "beneficiaries" (
    "id" TEXT NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "document_number" VARCHAR(30) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(16) NOT NULL,
    "origin_school" VARCHAR(200) NOT NULL,
    "program_id" TEXT NOT NULL,
    "current_semester" INTEGER NOT NULL,
    "admission_date" DATE NOT NULL,
    "cohort_year" INTEGER NOT NULL,
    "status" "BeneficiaryStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "beneficiaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "beneficiary_status_history" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "previous_status" "BeneficiaryStatus",
    "new_status" "BeneficiaryStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "effective_date" DATE NOT NULL,
    "changed_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "beneficiary_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotions" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "tracking_record_id" TEXT,
    "previous_semester" INTEGER NOT NULL,
    "new_semester" INTEGER NOT NULL,
    "result" "PromotionResult" NOT NULL,
    "evaluated_rules" JSONB NOT NULL,
    "notes" TEXT,
    "registered_by_id" TEXT NOT NULL,
    "approved_by_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "promotions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tracking_records" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "program_id" TEXT NOT NULL,
    "semester" INTEGER NOT NULL,
    "version_id" TEXT NOT NULL,
    "estimated_grade" DECIMAL(5,2),
    "final_grade" DECIMAL(5,2),
    "normalized_grade" DECIMAL(5,2),
    "academic_status" "AcademicStatus",
    "attendance_pct" DECIMAL(5,2),
    "failed_subjects" INTEGER,
    "merits" TEXT,
    "observations" TEXT,
    "recommendations" TEXT,
    "return_comment" TEXT,
    "status" "TrackingRecordStatus" NOT NULL DEFAULT 'OPEN',
    "closed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tracking_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cutoff_grades" (
    "id" TEXT NOT NULL,
    "tracking_record_id" TEXT NOT NULL,
    "component_id" TEXT NOT NULL,
    "grade" DECIMAL(5,2),
    "cumulative_grade" DECIMAL(5,2),
    "progress_pct" DECIMAL(5,2),
    "graded_on" DATE,
    "not_graded" BOOLEAN NOT NULL DEFAULT false,
    "not_graded_reason" TEXT,
    "notes" TEXT,
    "status" "CutoffGradeStatus" NOT NULL DEFAULT 'DRAFT',
    "registered_by_id" TEXT,
    "submitted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cutoff_grades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subject_records" (
    "id" TEXT NOT NULL,
    "tracking_record_id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "credits" INTEGER,
    "grade" DECIMAL(5,2),
    "status" "SubjectStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "subject_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "english_records" (
    "id" TEXT NOT NULL,
    "tracking_record_id" TEXT NOT NULL,
    "applies" BOOLEAN NOT NULL,
    "grade" DECIMAL(5,2),
    "passed" BOOLEAN,
    "language_level" VARCHAR(10),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "english_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wellbeing_indicators" (
    "id" TEXT NOT NULL,
    "tracking_record_id" TEXT NOT NULL,
    "dimension" "WellbeingDimension" NOT NULL,
    "indicator" VARCHAR(100) NOT NULL,
    "value" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "wellbeing_indicators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interviews" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "interviewee_role" "IntervieweeRole" NOT NULL,
    "purpose" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "interview_date" DATE NOT NULL,
    "registered_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "interviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "self_reports" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "window_name" VARCHAR(50) NOT NULL,
    "form_id" TEXT NOT NULL,
    "answers" JSONB NOT NULL,
    "trend" "SelfReportTrend",
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "self_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "condonation_plans" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "modality" VARCHAR(100) NOT NULL,
    "year" INTEGER NOT NULL,
    "objectives" TEXT NOT NULL,
    "description" TEXT,
    "duration_value" DECIMAL(7,2) NOT NULL,
    "duration_unit" "DurationUnit" NOT NULL,
    "intensity_hours" DECIMAL(7,2),
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "status" "CondonationPlanStatus" NOT NULL DEFAULT 'DRAFT',
    "review_notes" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "rejection_count" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" TEXT NOT NULL,
    "approved_by_id" TEXT,
    "approved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "condonation_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "condonation_plan_versions" (
    "id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "status" "CondonationPlanStatus" NOT NULL,
    "comment" TEXT,
    "submitted_by_id" TEXT NOT NULL,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "condonation_plan_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_activities" (
    "id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "catalog_item_id" TEXT NOT NULL,
    "description" TEXT,
    "committed_hours" DECIMAL(7,2) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "plan_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_executions" (
    "id" TEXT NOT NULL,
    "plan_activity_id" TEXT NOT NULL,
    "executed_on" DATE NOT NULL,
    "hours" DECIMAL(7,2) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "activity_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidences" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "plan_id" TEXT,
    "activity_execution_id" TEXT,
    "tracking_record_id" TEXT,
    "interview_id" TEXT,
    "evidence_type" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "file_path" TEXT NOT NULL,
    "file_format" "FileFormat" NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "file_hash" VARCHAR(64) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "previous_evidence_id" TEXT,
    "status" "EvidenceStatus" NOT NULL DEFAULT 'PENDING',
    "review_comment" TEXT,
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMPTZ(3),
    "uploaded_by_id" TEXT NOT NULL,
    "uploaded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evidences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_assessments" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "dimension" "RiskDimension" NOT NULL,
    "level" "RiskLevel" NOT NULL,
    "score" DECIMAL(5,2),
    "trend" "RiskTrend",
    "applied_rules" JSONB NOT NULL,
    "calculated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "risk_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "risk_assessment_id" TEXT,
    "alert_type" VARCHAR(100) NOT NULL,
    "reason" TEXT NOT NULL,
    "description" TEXT,
    "status" "FollowUpStatus" NOT NULL DEFAULT 'OPEN',
    "assignee_id" TEXT,
    "due_date" DATE,
    "closed_at" TIMESTAMPTZ(3),
    "closing_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "alert_id" TEXT,
    "task_type" VARCHAR(100) NOT NULL,
    "description" TEXT NOT NULL,
    "status" "FollowUpStatus" NOT NULL DEFAULT 'OPEN',
    "assignee_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "due_date" DATE,
    "closed_at" TIMESTAMPTZ(3),
    "closing_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "beneficiaries_document_number_key" ON "beneficiaries"("document_number");

-- CreateIndex
CREATE INDEX "beneficiaries_status_idx" ON "beneficiaries"("status");

-- CreateIndex
CREATE INDEX "beneficiaries_program_id_idx" ON "beneficiaries"("program_id");

-- CreateIndex
CREATE INDEX "beneficiaries_cohort_year_idx" ON "beneficiaries"("cohort_year");

-- CreateIndex
CREATE INDEX "beneficiary_status_history_beneficiary_id_created_at_idx" ON "beneficiary_status_history"("beneficiary_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "promotions_tracking_record_id_key" ON "promotions"("tracking_record_id");

-- CreateIndex
CREATE UNIQUE INDEX "promotions_beneficiary_id_period_id_key" ON "promotions"("beneficiary_id", "period_id");

-- CreateIndex
CREATE INDEX "tracking_records_period_id_idx" ON "tracking_records"("period_id");

-- CreateIndex
CREATE INDEX "tracking_records_period_id_status_idx" ON "tracking_records"("period_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "tracking_records_beneficiary_id_period_id_key" ON "tracking_records"("beneficiary_id", "period_id");

-- CreateIndex
CREATE UNIQUE INDEX "cutoff_grades_tracking_record_id_component_id_key" ON "cutoff_grades"("tracking_record_id", "component_id");

-- CreateIndex
CREATE INDEX "subject_records_tracking_record_id_idx" ON "subject_records"("tracking_record_id");

-- CreateIndex
CREATE UNIQUE INDEX "english_records_tracking_record_id_key" ON "english_records"("tracking_record_id");

-- CreateIndex
CREATE UNIQUE INDEX "wellbeing_indicators_tracking_record_id_indicator_key" ON "wellbeing_indicators"("tracking_record_id", "indicator");

-- CreateIndex
CREATE INDEX "interviews_beneficiary_id_period_id_idx" ON "interviews"("beneficiary_id", "period_id");

-- CreateIndex
CREATE UNIQUE INDEX "self_reports_beneficiary_id_period_id_window_name_key" ON "self_reports"("beneficiary_id", "period_id", "window_name");

-- CreateIndex
CREATE INDEX "condonation_plans_beneficiary_id_period_id_idx" ON "condonation_plans"("beneficiary_id", "period_id");

-- CreateIndex
CREATE INDEX "condonation_plans_status_idx" ON "condonation_plans"("status");

-- CreateIndex
CREATE UNIQUE INDEX "condonation_plan_versions_plan_id_version_key" ON "condonation_plan_versions"("plan_id", "version");

-- CreateIndex
CREATE INDEX "plan_activities_plan_id_idx" ON "plan_activities"("plan_id");

-- CreateIndex
CREATE INDEX "activity_executions_plan_activity_id_idx" ON "activity_executions"("plan_activity_id");

-- CreateIndex
CREATE INDEX "evidences_beneficiary_id_period_id_idx" ON "evidences"("beneficiary_id", "period_id");

-- CreateIndex
CREATE INDEX "evidences_status_idx" ON "evidences"("status");

-- CreateIndex
CREATE INDEX "risk_assessments_beneficiary_id_period_id_dimension_calcula_idx" ON "risk_assessments"("beneficiary_id", "period_id", "dimension", "calculated_at");

-- CreateIndex
CREATE INDEX "risk_assessments_level_idx" ON "risk_assessments"("level");

-- CreateIndex
CREATE INDEX "alerts_status_idx" ON "alerts"("status");

-- CreateIndex
CREATE INDEX "alerts_beneficiary_id_idx" ON "alerts"("beneficiary_id");

-- CreateIndex
CREATE INDEX "tasks_status_idx" ON "tasks"("status");

-- CreateIndex
CREATE INDEX "tasks_beneficiary_id_idx" ON "tasks"("beneficiary_id");

-- CreateIndex
CREATE INDEX "tasks_assignee_id_status_idx" ON "tasks"("assignee_id", "status");

-- AddForeignKey
ALTER TABLE "beneficiary_status_history" ADD CONSTRAINT "beneficiary_status_history_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_tracking_record_id_fkey" FOREIGN KEY ("tracking_record_id") REFERENCES "tracking_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cutoff_grades" ADD CONSTRAINT "cutoff_grades_tracking_record_id_fkey" FOREIGN KEY ("tracking_record_id") REFERENCES "tracking_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subject_records" ADD CONSTRAINT "subject_records_tracking_record_id_fkey" FOREIGN KEY ("tracking_record_id") REFERENCES "tracking_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "english_records" ADD CONSTRAINT "english_records_tracking_record_id_fkey" FOREIGN KEY ("tracking_record_id") REFERENCES "tracking_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wellbeing_indicators" ADD CONSTRAINT "wellbeing_indicators_tracking_record_id_fkey" FOREIGN KEY ("tracking_record_id") REFERENCES "tracking_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "self_reports" ADD CONSTRAINT "self_reports_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "condonation_plan_versions" ADD CONSTRAINT "condonation_plan_versions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "condonation_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activities" ADD CONSTRAINT "plan_activities_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "condonation_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_executions" ADD CONSTRAINT "activity_executions_plan_activity_id_fkey" FOREIGN KEY ("plan_activity_id") REFERENCES "plan_activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "condonation_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_activity_execution_id_fkey" FOREIGN KEY ("activity_execution_id") REFERENCES "activity_executions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_tracking_record_id_fkey" FOREIGN KEY ("tracking_record_id") REFERENCES "tracking_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_interview_id_fkey" FOREIGN KEY ("interview_id") REFERENCES "interviews"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_previous_evidence_id_fkey" FOREIGN KEY ("previous_evidence_id") REFERENCES "evidences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_assessments" ADD CONSTRAINT "risk_assessments_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_risk_assessment_id_fkey" FOREIGN KEY ("risk_assessment_id") REFERENCES "risk_assessments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_alert_id_fkey" FOREIGN KEY ("alert_id") REFERENCES "alerts"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- =============================================================================
-- Foreign keys to the shared tables in "public".
-- =============================================================================
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES public.programs("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "beneficiary_status_history" ADD CONSTRAINT "beneficiary_status_history_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES public."user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES public.academic_periods("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_registered_by_id_fkey" FOREIGN KEY ("registered_by_id") REFERENCES public."user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES public."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES public.academic_periods("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES public.programs("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES public.grading_model_versions("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cutoff_grades" ADD CONSTRAINT "cutoff_grades_component_id_fkey" FOREIGN KEY ("component_id") REFERENCES public.grading_model_components("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cutoff_grades" ADD CONSTRAINT "cutoff_grades_registered_by_id_fkey" FOREIGN KEY ("registered_by_id") REFERENCES public."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES public.academic_periods("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_registered_by_id_fkey" FOREIGN KEY ("registered_by_id") REFERENCES public."user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "self_reports" ADD CONSTRAINT "self_reports_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES public.academic_periods("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "self_reports" ADD CONSTRAINT "self_reports_form_id_fkey" FOREIGN KEY ("form_id") REFERENCES public.self_report_forms("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES public.academic_periods("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES public."user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES public."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "condonation_plan_versions" ADD CONSTRAINT "condonation_plan_versions_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES public."user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "plan_activities" ADD CONSTRAINT "plan_activities_catalog_item_id_fkey" FOREIGN KEY ("catalog_item_id") REFERENCES public.activity_catalog("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES public.academic_periods("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES public."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES public."user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "risk_assessments" ADD CONSTRAINT "risk_assessments_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES public.academic_periods("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES public."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES public."user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES public."user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =============================================================================
-- Rules that Prisma cannot express in schema.prisma.
-- =============================================================================

-- Beneficiaries
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_semester_check" CHECK ("current_semester" >= 1);
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_cohort_year_check" CHECK ("cohort_year" BETWEEN 1900 AND 9999);
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_phone_check" CHECK ("phone" ~ '^\+?[0-9]{7,15}$');

-- Academic tracking
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_semester_check" CHECK ("new_semester" >= "previous_semester");
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_semester_check" CHECK ("semester" >= 1);
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_attendance_check" CHECK (
  "attendance_pct" IS NULL OR "attendance_pct" BETWEEN 0 AND 100
);
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_normalized_grade_check" CHECK (
  "normalized_grade" IS NULL OR "normalized_grade" BETWEEN 0 AND 100
);
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_failed_subjects_check" CHECK (
  "failed_subjects" IS NULL OR "failed_subjects" >= 0
);
ALTER TABLE "cutoff_grades" ADD CONSTRAINT "cutoff_grades_progress_check" CHECK (
  "progress_pct" IS NULL OR "progress_pct" BETWEEN 0 AND 100
);
ALTER TABLE "cutoff_grades" ADD CONSTRAINT "cutoff_grades_not_graded_check" CHECK (
  NOT "not_graded" OR "not_graded_reason" IS NOT NULL
);
ALTER TABLE "cutoff_grades" ADD CONSTRAINT "cutoff_grades_submitted_check" CHECK (
  "status" <> 'SUBMITTED' OR "submitted_at" IS NOT NULL
);
ALTER TABLE "subject_records" ADD CONSTRAINT "subject_records_credits_check" CHECK ("credits" IS NULL OR "credits" > 0);

-- Condonation plan and evidences
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_dates_check" CHECK ("end_date" >= "start_date");
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_duration_check" CHECK ("duration_value" > 0);
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_approval_check" CHECK (
  "status" NOT IN ('APPROVED', 'IN_PROGRESS', 'REPORT_SUBMITTED', 'COMPLETED', 'PARTIAL', 'NOT_COMPLETED')
  OR ("approved_by_id" IS NOT NULL AND "approved_at" IS NOT NULL)
);
ALTER TABLE "plan_activities" ADD CONSTRAINT "plan_activities_hours_check" CHECK ("committed_hours" > 0);
ALTER TABLE "activity_executions" ADD CONSTRAINT "activity_executions_hours_check" CHECK ("hours" > 0);
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_size_check" CHECK ("size_bytes" > 0);
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_review_check" CHECK (
  "status" <> 'REJECTED' OR "review_comment" IS NOT NULL
);

-- Alerts and tasks
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_closing_check" CHECK (
  "status" <> 'CLOSED' OR ("closed_at" IS NOT NULL AND "closing_reason" IS NOT NULL)
);
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_closing_check" CHECK (
  "status" <> 'CLOSED' OR ("closed_at" IS NOT NULL AND "closing_reason" IS NOT NULL)
);

-- Keep public.beneficiary_index in step (the document number is unique across all the IES).
CREATE TRIGGER trg_beneficiaries_sync_index
AFTER INSERT OR DELETE OR UPDATE OF id, document_number ON "beneficiaries"
FOR EACH ROW
EXECUTE FUNCTION public.bdv_sync_beneficiary_index();
