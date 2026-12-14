-- CreateIndex
CREATE INDEX "ies_grading_models_from_period_id_idx" ON "ies_grading_models"("from_period_id");

-- CreateIndex
CREATE INDEX "ies_grading_models_to_period_id_idx" ON "ies_grading_models"("to_period_id");

-- CreateIndex
CREATE INDEX "promotion_rules_version_id_idx" ON "promotion_rules"("version_id");

-- CreateIndex
CREATE INDEX "risk_rules_version_id_idx" ON "risk_rules"("version_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_studentId_key" ON "user"("studentId");

-- CreateIndex
CREATE INDEX "user_iesId_idx" ON "user"("iesId");

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_iesId_fkey" FOREIGN KEY ("iesId") REFERENCES "ies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user" ADD CONSTRAINT "user_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "beneficiary_index"("beneficiary_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =============================================================================
-- Missing check constraints on public schema tables.
-- =============================================================================
UPDATE "academic_periods"
SET "grade_deadline" = "end_date"
WHERE "grade_deadline" > "end_date";

ALTER TABLE "user" ADD CONSTRAINT "user_role_check" CHECK (
  "role" IN ('ADMIN', 'SUPERVISOR', 'IES_OPERATOR', 'STUDENT')
);
ALTER TABLE "academic_periods" ADD CONSTRAINT "academic_periods_grade_deadline_check" CHECK (
  "grade_deadline" > "start_date" AND "grade_deadline" <= "end_date"
);
ALTER TABLE "risk_rules" ADD CONSTRAINT "risk_rules_weight_check" CHECK (
  "weight" IS NULL OR ("weight" > 0 AND "weight" <= 100)
);
ALTER TABLE "self_report_forms" ADD CONSTRAINT "self_report_forms_version_check" CHECK (
  "version" > 0
);
