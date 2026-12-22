-- CP-T009: annulment of condonation plans and the closing record (acta) that
-- the closure writes and a reopening stamps.

-- An annulled plan no longer blocks the closure of the beneficiary. It keeps
-- no semaphore: the existing CHECK already demands a NULL one outside the
-- three results.
ALTER TYPE "CondonationPlanStatus" ADD VALUE 'ANNULLED';

CREATE TABLE "condonation_closures" (
    "id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "beneficiary_id" TEXT NOT NULL,
    "closed_by_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "completed_hours" DECIMAL(7,2) NOT NULL,
    "committed_hours" DECIMAL(7,2) NOT NULL,
    "accepted_evidences" INTEGER NOT NULL,
    "closed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reopened_at" TIMESTAMPTZ(3),
    "reopened_by_id" TEXT,
    "reopen_reason" TEXT,

    CONSTRAINT "condonation_closures_pkey" PRIMARY KEY ("id"),
    -- A reopening always carries who did it and why.
    CONSTRAINT "condonation_closures_reopen_check" CHECK (
      ("reopened_at" IS NULL AND "reopened_by_id" IS NULL AND "reopen_reason" IS NULL)
      OR ("reopened_at" IS NOT NULL AND "reopened_by_id" IS NOT NULL AND "reopen_reason" IS NOT NULL)
    )
);

CREATE INDEX "condonation_closures_plan_id_idx" ON "condonation_closures"("plan_id");
CREATE INDEX "condonation_closures_beneficiary_id_idx" ON "condonation_closures"("beneficiary_id");

-- Only one closure per beneficiary can be open at a time.
CREATE UNIQUE INDEX "condonation_closures_open_key"
  ON "condonation_closures"("beneficiary_id")
  WHERE "reopened_at" IS NULL;

ALTER TABLE "condonation_closures" ADD CONSTRAINT "condonation_closures_beneficiary_id_fkey"
  FOREIGN KEY ("beneficiary_id") REFERENCES "beneficiaries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Closures that already existed kept their record as a status-history row
-- (GRADUATED -> GRADUATED with cause CONDONATION, id = plan id).
INSERT INTO "condonation_closures"
  ("id", "plan_id", "beneficiary_id", "closed_by_id", "reason",
   "completed_hours", "committed_hours", "accepted_evidences", "closed_at")
SELECT h."id", h."id", h."beneficiary_id", h."changed_by_id", h."reason",
  COALESCE((SELECT sum(e."hours") FROM "activity_executions" e
    JOIN "plan_activities" a ON a."id" = e."plan_activity_id"
    WHERE a."plan_id" = h."id"), 0),
  COALESCE(p."intensity_hours", 0),
  (SELECT count(*)::int FROM "evidences" v WHERE v."plan_id" = h."id" AND v."status" = 'ACCEPTED'),
  h."created_at"
FROM "beneficiary_status_history" h
JOIN "condonation_plans" p ON p."id" = h."id"
WHERE h."previous_status" = 'GRADUATED' AND h."new_status" = 'GRADUATED'
  AND h."cause" = 'CONDONATION';
