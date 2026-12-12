-- CreateEnum
CREATE TYPE "IesStatus" AS ENUM ('DRAFT', 'ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "ProgramSchedule" AS ENUM ('DAY', 'NIGHT', 'MIXED', 'VIRTUAL');

-- CreateEnum
CREATE TYPE "PeriodStatus" AS ENUM ('SCHEDULED', 'OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "GradingModelType" AS ENUM ('SINGLE_GRADE', 'CUTOFFS');

-- CreateEnum
CREATE TYPE "SingleGradeMode" AS ENUM ('DIRECT', 'AVERAGE');

-- CreateEnum
CREATE TYPE "AverageType" AS ENUM ('SIMPLE', 'WEIGHTED');

-- CreateEnum
CREATE TYPE "CutoffGradeType" AS ENUM ('WEIGHTED', 'CUMULATIVE', 'PROGRESS');

-- CreateEnum
CREATE TYPE "MissingCutoffPolicy" AS ENUM ('EXCLUDE', 'ZERO');

-- CreateEnum
CREATE TYPE "Periodicity" AS ENUM ('SEMIANNUAL', 'QUARTERLY', 'FOUR_MONTH', 'ANNUAL');

-- CreateEnum
CREATE TYPE "EnglishMode" AS ENUM ('NOT_APPLICABLE', 'CURRICULAR', 'EXTRACURRICULAR');

-- CreateEnum
CREATE TYPE "GradingModelVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "RiskDimension" AS ENUM ('ACADEMIC', 'WELLBEING', 'LIFE_PROJECT', 'CONDONATION', 'OVERALL');

-- CreateEnum
CREATE TYPE "RiskLevel" AS ENUM ('NO_DATA', 'MINIMAL', 'LOW', 'MODERATE', 'HIGH');

-- CreateTable
CREATE TABLE "ies" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "tax_id" VARCHAR(30) NOT NULL,
    "schema_name" VARCHAR(63) NOT NULL,
    "contact_info" JSONB,
    "status" "IesStatus" NOT NULL DEFAULT 'DRAFT',
    "delegates_grading_model" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programs" (
    "id" TEXT NOT NULL,
    "ies_id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "duration_semesters" INTEGER NOT NULL,
    "schedule" "ProgramSchedule" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_periods" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "start_date" TIMESTAMPTZ(3) NOT NULL,
    "end_date" TIMESTAMPTZ(3) NOT NULL,
    "grade_deadline" TIMESTAMPTZ(3) NOT NULL,
    "grade_cutoff_windows" JSONB NOT NULL DEFAULT '[]',
    "self_report_windows" JSONB NOT NULL DEFAULT '[]',
    "status" "PeriodStatus" NOT NULL DEFAULT 'SCHEDULED',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "academic_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "period_ies_configs" (
    "period_id" TEXT NOT NULL,
    "ies_id" TEXT NOT NULL,
    "extended_deadline" TIMESTAMPTZ(3),
    "extension_reason" TEXT,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "closed_at" TIMESTAMPTZ(3),
    "closing_reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "period_ies_configs_pkey" PRIMARY KEY ("period_id","ies_id")
);

-- CreateTable
CREATE TABLE "grading_models" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "model_type" "GradingModelType" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "grading_models_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grading_model_versions" (
    "id" TEXT NOT NULL,
    "grading_model_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "source_version_id" TEXT,
    "scale_min" DECIMAL(5,2) NOT NULL,
    "scale_max" DECIMAL(5,2) NOT NULL,
    "decimals" INTEGER NOT NULL DEFAULT 1,
    "passing_grade" DECIMAL(5,2) NOT NULL,
    "risk_threshold" DECIMAL(5,2),
    "periodicity" "Periodicity" NOT NULL,
    "tracks_attendance" BOOLEAN NOT NULL DEFAULT false,
    "min_attendance_pct" DECIMAL(5,2),
    "english_mode" "EnglishMode" NOT NULL DEFAULT 'NOT_APPLICABLE',
    "english_passing_grade" DECIMAL(5,2),
    "tracks_merits" BOOLEAN NOT NULL DEFAULT false,
    "tracks_failed_subjects" BOOLEAN NOT NULL DEFAULT false,
    "max_failed_subjects" INTEGER,
    "status" "GradingModelVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "published_by_id" TEXT,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "grading_model_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "single_grade_configs" (
    "version_id" TEXT NOT NULL,
    "mode" "SingleGradeMode" NOT NULL,
    "grade_count" INTEGER NOT NULL,
    "average_type" "AverageType",
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "single_grade_configs_pkey" PRIMARY KEY ("version_id")
);

-- CreateTable
CREATE TABLE "cutoff_configs" (
    "version_id" TEXT NOT NULL,
    "cutoff_count" INTEGER NOT NULL,
    "grade_type" "CutoffGradeType" NOT NULL,
    "project_progress" BOOLEAN,
    "missing_cutoff_policy" "MissingCutoffPolicy" NOT NULL DEFAULT 'EXCLUDE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "cutoff_configs_pkey" PRIMARY KEY ("version_id")
);

-- CreateTable
CREATE TABLE "grading_model_components" (
    "id" TEXT NOT NULL,
    "version_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "weight_pct" DECIMAL(5,2),
    "required" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "grading_model_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ies_grading_models" (
    "id" TEXT NOT NULL,
    "ies_id" TEXT NOT NULL,
    "program_id" TEXT,
    "version_id" TEXT NOT NULL,
    "from_period_id" TEXT NOT NULL,
    "to_period_id" TEXT,
    "reason" TEXT,
    "registered_by_id" TEXT NOT NULL,
    "registered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ies_grading_models_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotion_rules" (
    "id" TEXT NOT NULL,
    "version_id" TEXT,
    "indicator" VARCHAR(100) NOT NULL,
    "operator" VARCHAR(10) NOT NULL,
    "value" DECIMAL(7,2) NOT NULL,
    "blocking" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "promotion_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_rules" (
    "id" TEXT NOT NULL,
    "version_id" TEXT,
    "dimension" "RiskDimension" NOT NULL,
    "indicator" VARCHAR(100) NOT NULL,
    "operator" VARCHAR(10) NOT NULL,
    "value" DECIMAL(7,2) NOT NULL,
    "level" "RiskLevel" NOT NULL,
    "weight" DECIMAL(5,2),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "risk_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "self_report_forms" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "questions" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "self_report_forms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_catalog" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "is_other" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activity_catalog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "beneficiary_index" (
    "document_number" VARCHAR(30) NOT NULL,
    "ies_id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "beneficiary_index_pkey" PRIMARY KEY ("document_number")
);

-- CreateIndex
CREATE UNIQUE INDEX "ies_schema_name_key" ON "ies"("schema_name");

-- CreateIndex
CREATE UNIQUE INDEX "programs_ies_id_name_schedule_key" ON "programs"("ies_id", "name", "schedule");

-- CreateIndex
CREATE UNIQUE INDEX "academic_periods_code_key" ON "academic_periods"("code");

-- CreateIndex
CREATE INDEX "period_ies_configs_ies_id_idx" ON "period_ies_configs"("ies_id");

-- CreateIndex
CREATE UNIQUE INDEX "grading_models_code_key" ON "grading_models"("code");

-- CreateIndex
CREATE UNIQUE INDEX "grading_model_versions_grading_model_id_version_key" ON "grading_model_versions"("grading_model_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "grading_model_components_version_id_position_key" ON "grading_model_components"("version_id", "position");

-- CreateIndex
CREATE INDEX "ies_grading_models_version_id_idx" ON "ies_grading_models"("version_id");

-- CreateIndex
CREATE UNIQUE INDEX "ies_grading_models_ies_id_program_id_from_period_id_key" ON "ies_grading_models"("ies_id", "program_id", "from_period_id");

-- CreateIndex
CREATE UNIQUE INDEX "self_report_forms_version_key" ON "self_report_forms"("version");

-- CreateIndex
CREATE UNIQUE INDEX "activity_catalog_name_key" ON "activity_catalog"("name");

-- CreateIndex
CREATE UNIQUE INDEX "beneficiary_index_beneficiary_id_key" ON "beneficiary_index"("beneficiary_id");

-- CreateIndex
CREATE INDEX "beneficiary_index_ies_id_idx" ON "beneficiary_index"("ies_id");

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_ies_id_fkey" FOREIGN KEY ("ies_id") REFERENCES "ies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "period_ies_configs" ADD CONSTRAINT "period_ies_configs_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "academic_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "period_ies_configs" ADD CONSTRAINT "period_ies_configs_ies_id_fkey" FOREIGN KEY ("ies_id") REFERENCES "ies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_grading_model_id_fkey" FOREIGN KEY ("grading_model_id") REFERENCES "grading_models"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_source_version_id_fkey" FOREIGN KEY ("source_version_id") REFERENCES "grading_model_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "single_grade_configs" ADD CONSTRAINT "single_grade_configs_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "grading_model_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cutoff_configs" ADD CONSTRAINT "cutoff_configs_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "grading_model_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_model_components" ADD CONSTRAINT "grading_model_components_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "grading_model_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ies_grading_models" ADD CONSTRAINT "ies_grading_models_ies_id_fkey" FOREIGN KEY ("ies_id") REFERENCES "ies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ies_grading_models" ADD CONSTRAINT "ies_grading_models_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ies_grading_models" ADD CONSTRAINT "ies_grading_models_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "grading_model_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ies_grading_models" ADD CONSTRAINT "ies_grading_models_from_period_id_fkey" FOREIGN KEY ("from_period_id") REFERENCES "academic_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ies_grading_models" ADD CONSTRAINT "ies_grading_models_to_period_id_fkey" FOREIGN KEY ("to_period_id") REFERENCES "academic_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ies_grading_models" ADD CONSTRAINT "ies_grading_models_registered_by_id_fkey" FOREIGN KEY ("registered_by_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_rules" ADD CONSTRAINT "promotion_rules_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "grading_model_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_rules" ADD CONSTRAINT "risk_rules_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "grading_model_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "beneficiary_index" ADD CONSTRAINT "beneficiary_index_ies_id_fkey" FOREIGN KEY ("ies_id") REFERENCES "ies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- =============================================================================
-- Rules that Prisma cannot express in schema.prisma.
-- =============================================================================

-- The tax id (NIT) is unique without regard to case.
CREATE UNIQUE INDEX "ies_tax_id_lower_key" ON "ies" (lower("tax_id"));

-- A null program_id means "every program": it may appear only once per IES and period.
DROP INDEX "ies_grading_models_ies_id_program_id_from_period_id_key";
CREATE UNIQUE INDEX "ies_grading_models_ies_id_program_id_from_period_id_key"
  ON "ies_grading_models" ("ies_id", "program_id", "from_period_id") NULLS NOT DISTINCT;

-- IES, programs and periods
ALTER TABLE "programs" ADD CONSTRAINT "programs_duration_check" CHECK ("duration_semesters" > 0);
ALTER TABLE "academic_periods" ADD CONSTRAINT "academic_periods_dates_check" CHECK ("end_date" > "start_date");
ALTER TABLE "period_ies_configs" ADD CONSTRAINT "period_ies_configs_extension_check" CHECK (
  "extended_deadline" IS NULL OR "extension_reason" IS NOT NULL
);
ALTER TABLE "period_ies_configs" ADD CONSTRAINT "period_ies_configs_closed_check" CHECK (
  NOT "closed" OR "closed_at" IS NOT NULL
);

-- Grading models
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_version_check" CHECK ("version" > 0);
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_scale_check" CHECK ("scale_max" > "scale_min");
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_decimals_check" CHECK ("decimals" BETWEEN 0 AND 2);
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_passing_grade_check" CHECK (
  "passing_grade" BETWEEN "scale_min" AND "scale_max"
);
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_risk_threshold_check" CHECK (
  "risk_threshold" IS NULL OR "risk_threshold" BETWEEN "scale_min" AND "scale_max"
);
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_attendance_check" CHECK (
  NOT "tracks_attendance" OR "min_attendance_pct" BETWEEN 0 AND 100
);
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_english_check" CHECK (
  "english_mode" = 'NOT_APPLICABLE' OR "english_passing_grade" IS NOT NULL
);
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_failed_subjects_check" CHECK (
  NOT "tracks_failed_subjects" OR "max_failed_subjects" >= 0
);
ALTER TABLE "grading_model_versions" ADD CONSTRAINT "grading_model_versions_published_check" CHECK (
  "status" <> 'PUBLISHED' OR ("published_by_id" IS NOT NULL AND "published_at" IS NOT NULL)
);
ALTER TABLE "single_grade_configs" ADD CONSTRAINT "single_grade_configs_mode_check" CHECK (
  ("mode" = 'DIRECT' AND "grade_count" = 1 AND "average_type" IS NULL) OR
  ("mode" = 'AVERAGE' AND "grade_count" BETWEEN 2 AND 5 AND "average_type" IS NOT NULL)
);
ALTER TABLE "cutoff_configs" ADD CONSTRAINT "cutoff_configs_count_check" CHECK ("cutoff_count" BETWEEN 1 AND 5);
ALTER TABLE "cutoff_configs" ADD CONSTRAINT "cutoff_configs_progress_check" CHECK (
  ("grade_type" = 'PROGRESS') = ("project_progress" IS NOT NULL)
);
ALTER TABLE "grading_model_components" ADD CONSTRAINT "grading_model_components_position_check" CHECK ("position" BETWEEN 1 AND 5);
ALTER TABLE "grading_model_components" ADD CONSTRAINT "grading_model_components_weight_check" CHECK (
  "weight_pct" IS NULL OR ("weight_pct" > 0 AND "weight_pct" <= 100)
);

-- A PUBLISHED version is frozen: the only change allowed is archiving it.
CREATE OR REPLACE FUNCTION bdv_grading_model_version_locked()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'PUBLISHED' AND NOT (
    NEW.status = 'ARCHIVED'
    AND (to_jsonb(NEW) - 'status' - 'updated_at') = (to_jsonb(OLD) - 'status' - 'updated_at')
  ) THEN
    RAISE EXCEPTION 'A PUBLISHED grading model version cannot be edited: create a new version';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_grading_model_versions_locked
BEFORE UPDATE ON "grading_model_versions"
FOR EACH ROW
EXECUTE FUNCTION bdv_grading_model_version_locked();

-- =============================================================================
-- One Postgres schema per IES.
-- =============================================================================

-- The schema name is used in dynamic SQL: lowercase letters, digits and "_" only.
ALTER TABLE "ies" ADD CONSTRAINT "ies_schema_name_check" CHECK ("schema_name" ~ '^ies_[a-z0-9_]{2,40}$');

-- Keeps public.beneficiary_index in step with the beneficiaries table of every
-- IES schema (the tenant migration adds the trigger). The primary key of the
-- index rejects a document number that already exists in another IES.
CREATE OR REPLACE FUNCTION bdv_sync_beneficiary_index()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_ies_id text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.beneficiary_index WHERE beneficiary_id = OLD.id;
    RETURN OLD;
  END IF;

  SELECT id INTO v_ies_id FROM public.ies WHERE schema_name = TG_TABLE_SCHEMA;
  IF v_ies_id IS NULL THEN
    RAISE EXCEPTION 'Schema % does not belong to any IES', TG_TABLE_SCHEMA;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    DELETE FROM public.beneficiary_index WHERE beneficiary_id = OLD.id;
  END IF;
  INSERT INTO public.beneficiary_index (document_number, ies_id, beneficiary_id, updated_at)
  VALUES (NEW.document_number, v_ies_id, NEW.id, now());
  RETURN NEW;
END;
$$;

-- Consolidated views for the Secretariat (ADMIN, SUPERVISOR): public.v_<table>
-- joins the same table of every IES schema and adds ies_id.
-- scripts/migrate-tenants.ts calls this function after creating or migrating
-- an IES schema. Enums are cast to text because each schema has its own types.
CREATE OR REPLACE FUNCTION bdv_refresh_consolidated_views()
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_table text;
  v_parts text[];
  v_columns text;
  r record;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'beneficiaries', 'tracking_records', 'cutoff_grades', 'promotions',
    'self_reports', 'interviews', 'condonation_plans', 'plan_activities',
    'activity_executions', 'evidences', 'risk_assessments', 'alerts', 'tasks'
  ] LOOP
    v_parts := ARRAY[]::text[];
    FOR r IN
      SELECT i.id, i.schema_name FROM public.ies i
      WHERE EXISTS (SELECT 1 FROM information_schema.tables t
                    WHERE t.table_schema = i.schema_name AND t.table_name = v_table)
      ORDER BY i.schema_name
    LOOP
      SELECT string_agg(
               CASE WHEN c.data_type = 'USER-DEFINED'
                    THEN format('t.%I::text AS %I', c.column_name, c.column_name)
                    ELSE format('t.%I', c.column_name) END,
               ', ' ORDER BY c.ordinal_position)
        INTO v_columns
        FROM information_schema.columns c
       WHERE c.table_schema = r.schema_name AND c.table_name = v_table;
      v_parts := v_parts || format('SELECT %L::text AS ies_id, %s FROM %I.%I t',
                                   r.id, v_columns, r.schema_name, v_table);
    END LOOP;

    EXECUTE format('DROP VIEW IF EXISTS public.%I', 'v_' || v_table);
    IF array_length(v_parts, 1) > 0 THEN
      EXECUTE format('CREATE VIEW public.%I WITH (security_invoker = true) AS %s',
                     'v_' || v_table, array_to_string(v_parts, ' UNION ALL '));
    END IF;
  END LOOP;
END;
$$;
