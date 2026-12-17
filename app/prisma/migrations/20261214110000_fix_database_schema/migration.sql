-- CreateIndex
CREATE INDEX "ies_grading_models_from_period_id_idx" ON "ies_grading_models"("from_period_id");

-- CreateIndex
CREATE INDEX "ies_grading_models_to_period_id_idx" ON "ies_grading_models"("to_period_id");

-- CreateIndex
CREATE INDEX "promotion_rules_version_id_idx" ON "promotion_rules"("version_id");

-- CreateIndex
CREATE INDEX "risk_rules_version_id_idx" ON "risk_rules"("version_id");

-- CreateIndex
-- Fails, with the duplicated key, if two users already share a student record.
CREATE UNIQUE INDEX "user_studentId_key" ON "user"("studentId");

-- CreateIndex
CREATE INDEX "user_iesId_idx" ON "user"("iesId");

-- =============================================================================
-- NOT VALID: the new foreign keys and checks apply to every new or changed row,
-- but existing rows are not scanned, so data written before these rules does
-- not block the migration. Fix those rows and run VALIDATE CONSTRAINT later.
-- The role check belongs to the HU-21 migration (20261214120000).
-- =============================================================================

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_iesId_fkey" FOREIGN KEY ("iesId") REFERENCES "ies"("id") ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "beneficiary_index"("beneficiary_id") ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;

-- Existing periods whose grade deadline falls after their end are kept as they
-- are: the rule is enforced on their next change, not rewritten here.
ALTER TABLE "academic_periods" ADD CONSTRAINT "academic_periods_grade_deadline_check" CHECK (
  "grade_deadline" > "start_date" AND "grade_deadline" <= "end_date"
) NOT VALID;
ALTER TABLE "risk_rules" ADD CONSTRAINT "risk_rules_weight_check" CHECK (
  "weight" IS NULL OR ("weight" > 0 AND "weight" <= 100)
) NOT VALID;
ALTER TABLE "self_report_forms" ADD CONSTRAINT "self_report_forms_version_check" CHECK (
  "version" > 0
) NOT VALID;
