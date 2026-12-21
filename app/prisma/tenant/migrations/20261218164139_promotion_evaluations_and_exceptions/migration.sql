-- CreateEnum
CREATE TYPE "PromotionClassification" AS ENUM ('ELIGIBLE', 'NOT_ELIGIBLE', 'REQUIRES_DECISION');

-- CreateEnum
CREATE TYPE "PromotionExceptionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "promotion_evaluations" (
    "id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "tracking_record_id" TEXT,
    "current_semester" INTEGER NOT NULL,
    "program_duration_semesters" INTEGER NOT NULL,
    "computed_classification" "PromotionClassification" NOT NULL,
    "effective_classification" "PromotionClassification" NOT NULL,
    "evaluated_rules" JSONB NOT NULL,
    "manual_adjustment_reason" TEXT,
    "adjusted_by_id" TEXT,
    "adjusted_at" TIMESTAMPTZ(3),
    "evaluated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "promotion_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promotion_exceptions" (
    "id" TEXT NOT NULL,
    "evaluation_id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "PromotionExceptionStatus" NOT NULL DEFAULT 'PENDING',
    "requested_by_id" TEXT NOT NULL,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMPTZ(3),
    "review_comment" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "promotion_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "promotion_evaluations_tracking_record_id_key" ON "promotion_evaluations"("tracking_record_id");

-- CreateIndex
CREATE INDEX "promotion_evaluations_period_id_effective_classification_idx" ON "promotion_evaluations"("period_id", "effective_classification");

-- CreateIndex
CREATE UNIQUE INDEX "promotion_evaluations_beneficiary_id_period_id_key" ON "promotion_evaluations"("beneficiary_id", "period_id");

-- CreateIndex
CREATE UNIQUE INDEX "promotion_exceptions_evaluation_id_key" ON "promotion_exceptions"("evaluation_id");

-- CreateIndex
CREATE INDEX "promotion_exceptions_period_id_status_idx" ON "promotion_exceptions"("period_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "promotion_exceptions_beneficiary_id_period_id_key" ON "promotion_exceptions"("beneficiary_id", "period_id");

-- AddForeignKey
ALTER TABLE "promotion_evaluations" ADD CONSTRAINT "promotion_evaluations_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_evaluations" ADD CONSTRAINT "promotion_evaluations_tracking_record_id_fkey" FOREIGN KEY ("tracking_record_id") REFERENCES "tracking_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_exceptions" ADD CONSTRAINT "promotion_exceptions_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "promotion_evaluations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promotion_exceptions" ADD CONSTRAINT "promotion_exceptions_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Foreign keys to shared tables in "public".
ALTER TABLE "promotion_evaluations" ADD CONSTRAINT "promotion_evaluations_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES public.academic_periods("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "promotion_evaluations" ADD CONSTRAINT "promotion_evaluations_adjusted_by_id_fkey" FOREIGN KEY ("adjusted_by_id") REFERENCES public."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "promotion_exceptions" ADD CONSTRAINT "promotion_exceptions_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES public.academic_periods("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "promotion_exceptions" ADD CONSTRAINT "promotion_exceptions_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES public."user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "promotion_exceptions" ADD CONSTRAINT "promotion_exceptions_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES public."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Integrity constraints for evaluations, manual adjustments and exception reviews.
ALTER TABLE "promotion_evaluations" ADD CONSTRAINT "promotion_evaluations_semester_check" CHECK ("current_semester" >= 1 AND "program_duration_semesters" >= 1);
ALTER TABLE "promotion_evaluations" ADD CONSTRAINT "promotion_evaluations_adjustment_reason_check" CHECK (("effective_classification" = "computed_classification" AND "adjusted_by_id" IS NULL) OR btrim(coalesce("manual_adjustment_reason", '')) <> '');
ALTER TABLE "promotion_exceptions" ADD CONSTRAINT "promotion_exceptions_reason_check" CHECK (btrim(coalesce("reason", '')) <> '');
ALTER TABLE "promotion_exceptions" ADD CONSTRAINT "promotion_exceptions_review_check" CHECK ("status" = 'PENDING' OR ("reviewed_by_id" IS NOT NULL AND "reviewed_at" IS NOT NULL));
ALTER TABLE "promotion_exceptions" ADD CONSTRAINT "promotion_exceptions_rejected_comment_check" CHECK ("status" <> 'REJECTED' OR btrim(coalesce("review_comment", '')) <> '');
