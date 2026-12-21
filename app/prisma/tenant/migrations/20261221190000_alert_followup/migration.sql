-- One open alert per cause (student, type, period), its history and the actions
-- taken to follow it up (F11).
ALTER TABLE "alerts"
  ADD COLUMN "period_id" TEXT,
  ADD COLUMN "notified_at" TIMESTAMPTZ(3);

UPDATE "alerts" a SET "period_id" = r."period_id"
FROM "risk_assessments" r
WHERE r."id" = a."risk_assessment_id";

-- Alerts that already existed are not announced again.
UPDATE "alerts" SET "notified_at" = now();

-- Keep the newest open alert of each cause, so the unique index can be built.
UPDATE "alerts" a
SET "status" = 'CLOSED', "closed_at" = now(), "updated_at" = now(),
  "closing_reason" = 'Duplicate of a newer alert.'
FROM (
  SELECT "id", row_number() OVER (
    PARTITION BY "beneficiary_id", "alert_type", "period_id"
    ORDER BY "created_at" DESC, "id" DESC) AS position
  FROM "alerts"
  WHERE "status" = 'OPEN' AND "period_id" IS NOT NULL
) d
WHERE d."id" = a."id" AND d.position > 1;

CREATE UNIQUE INDEX "alerts_open_cause_key"
  ON "alerts"("beneficiary_id", "alert_type", "period_id")
  WHERE "status" = 'OPEN';
CREATE INDEX "alerts_pending_notice_idx" ON "alerts"("created_at")
  WHERE "notified_at" IS NULL;

CREATE TABLE "alert_history" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "alert_id" TEXT NOT NULL,
  "risk_assessment_id" TEXT,
  "level" TEXT,
  "reason" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "alert_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "alert_history_alert_id_fkey" FOREIGN KEY ("alert_id")
    REFERENCES "alerts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "alert_history_risk_assessment_id_fkey" FOREIGN KEY ("risk_assessment_id")
    REFERENCES "risk_assessments"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "alert_history_alert_id_created_at_idx" ON "alert_history"("alert_id", "created_at");
CREATE INDEX "alert_history_risk_assessment_id_idx" ON "alert_history"("risk_assessment_id");

CREATE TABLE "alert_actions" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid()::text,
  "alert_id" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "assignee_id" TEXT,
  "due_date" DATE,
  "status" "FollowUpStatus" NOT NULL DEFAULT 'OPEN',
  "created_by_id" TEXT NOT NULL,
  "completed_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "alert_actions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "alert_actions_alert_id_fkey" FOREIGN KEY ("alert_id")
    REFERENCES "alerts"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "alert_actions_alert_id_idx" ON "alert_actions"("alert_id");
CREATE INDEX "alert_actions_status_due_date_idx" ON "alert_actions"("status", "due_date");

-- Reminders already sent, so the sweep never repeats one.
CREATE TABLE "self_report_reminders" (
  "beneficiary_id" TEXT NOT NULL,
  "period_id" TEXT NOT NULL,
  "window_name" VARCHAR(50) NOT NULL,
  "kind" VARCHAR(10) NOT NULL,
  "sent_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "self_report_reminders_pkey"
    PRIMARY KEY ("beneficiary_id", "period_id", "window_name", "kind"),
  CONSTRAINT "self_report_reminders_beneficiary_id_fkey" FOREIGN KEY ("beneficiary_id")
    REFERENCES "beneficiaries"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
