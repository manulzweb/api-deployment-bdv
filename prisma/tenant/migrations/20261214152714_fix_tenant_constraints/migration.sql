-- CreateIndex
CREATE INDEX "beneficiaries_email_idx" ON "beneficiaries"("email");

-- CreateIndex
CREATE INDEX "condonation_plans_created_by_id_idx" ON "condonation_plans"("created_by_id");

-- CreateIndex
CREATE INDEX "evidences_plan_id_idx" ON "evidences"("plan_id");

-- CreateIndex
CREATE INDEX "evidences_activity_execution_id_idx" ON "evidences"("activity_execution_id");

-- CreateIndex
CREATE INDEX "evidences_tracking_record_id_idx" ON "evidences"("tracking_record_id");

-- CreateIndex
CREATE INDEX "evidences_interview_id_idx" ON "evidences"("interview_id");

-- =============================================================================
-- Missing check constraints on tenant schema tables. NOT VALID: they apply to
-- every new or changed row without scanning existing ones, so rows written
-- before these rules do not block the migration of an IES.
-- =============================================================================
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_closed_check" CHECK (
  "status" <> 'CLOSED' OR "closed_at" IS NOT NULL
) NOT VALID;
ALTER TABLE "cutoff_grades" ADD CONSTRAINT "cutoff_grades_not_graded_no_grade_check" CHECK (
  NOT "not_graded" OR ("grade" IS NULL AND "cumulative_grade" IS NULL)
) NOT VALID;
ALTER TABLE "subject_records" ADD CONSTRAINT "subject_records_grade_check" CHECK (
  "grade" IS NULL OR "grade" >= 0
) NOT VALID;
ALTER TABLE "english_records" ADD CONSTRAINT "english_records_grade_check" CHECK (
  "grade" IS NULL OR "grade" >= 0
) NOT VALID;
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_version_check" CHECK (
  "version" >= 1
) NOT VALID;
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_rejection_count_check" CHECK (
  "rejection_count" >= 0
) NOT VALID;
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_intensity_hours_check" CHECK (
  "intensity_hours" IS NULL OR "intensity_hours" > 0
) NOT VALID;
ALTER TABLE "condonation_plan_versions" ADD CONSTRAINT "condonation_plan_versions_version_check" CHECK (
  "version" >= 1
) NOT VALID;
ALTER TABLE "evidences" ADD CONSTRAINT "evidences_version_check" CHECK (
  "version" >= 1
) NOT VALID;
