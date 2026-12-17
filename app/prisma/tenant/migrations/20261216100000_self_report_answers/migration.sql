-- =============================================================================
-- HU-14: one row per answer of a self-report, instead of a JSON document.
-- Additive: the JSON column "answers" stays, with its rows, for the
-- self-reports written before this table; new ones leave it null.
-- =============================================================================

-- AlterTable
ALTER TABLE "self_reports" ALTER COLUMN "answers" DROP NOT NULL;

-- CreateTable
CREATE TABLE "self_report_answers" (
    "id" TEXT NOT NULL,
    "self_report_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "option_id" TEXT,
    "answer_text" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "self_report_answers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "self_report_answers_question_id_idx" ON "self_report_answers"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "self_report_answers_self_report_id_question_id_key" ON "self_report_answers"("self_report_id", "question_id");

-- AddForeignKey
ALTER TABLE "self_report_answers" ADD CONSTRAINT "self_report_answers_self_report_id_fkey" FOREIGN KEY ("self_report_id") REFERENCES "self_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- An answer is either one option or one non-blank text, never both.
ALTER TABLE "self_report_answers" ADD CONSTRAINT "self_report_answers_option_or_text_check" CHECK (
  ("option_id" IS NOT NULL AND "answer_text" IS NULL)
  OR ("option_id" IS NULL AND "answer_text" IS NOT NULL AND btrim("answer_text") <> '')
);

-- =============================================================================
-- Foreign keys to the question bank in "public". The composite one makes the
-- database reject an option of another question; with "option_id" null (open
-- answers) it is not checked.
-- =============================================================================
ALTER TABLE "self_report_answers" ADD CONSTRAINT "self_report_answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES public.self_report_questions("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "self_report_answers" ADD CONSTRAINT "self_report_answers_question_option_fkey" FOREIGN KEY ("question_id", "option_id") REFERENCES public.self_report_options("question_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
