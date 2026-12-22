-- Beneficiary statuses go from seven to four: ACTIVE, SUSPENDED (absorbs
-- DEFERRED), WITHDRAWN (absorbs BENEFIT_LOST) and GRADUATED (absorbs CONDONED).
-- What told the old statuses apart becomes the cause of the status, on the
-- beneficiary and on every history row, so no reason is lost.
-- PostgreSQL cannot drop enum values: a new type replaces the old one, and
-- every column is converted with the mapping in a single transaction.
-- scripts/migrate-tenants.ts drops the public.v_* views before and rebuilds
-- them after, so no view holds the old type.
BEGIN;

CREATE TYPE "BeneficiaryStatusCause" AS ENUM (
  'SUSPENSION',
  'DEFERRAL',
  'WITHDRAWAL',
  'BENEFIT_LOSS',
  'GRADUATION',
  'CONDONATION'
);

ALTER TABLE "beneficiaries" ADD COLUMN "status_cause" "BeneficiaryStatusCause";
ALTER TABLE "beneficiary_status_history" ADD COLUMN "cause" "BeneficiaryStatusCause";

-- No trigger watches these columns (the index sync and the program check fire
-- on other columns), so the backfill queues no risk job.
-- The cause each old status stands for; ACTIVE has none.
UPDATE "beneficiaries" SET "status_cause" = CASE "status"::text
    WHEN 'SUSPENDED' THEN 'SUSPENSION'
    WHEN 'DEFERRED' THEN 'DEFERRAL'
    WHEN 'WITHDRAWN' THEN 'WITHDRAWAL'
    WHEN 'BENEFIT_LOST' THEN 'BENEFIT_LOSS'
    WHEN 'GRADUATED' THEN 'GRADUATION'
    WHEN 'CONDONED' THEN 'CONDONATION'
  END::"BeneficiaryStatusCause";
UPDATE "beneficiary_status_history" SET "cause" = CASE "new_status"::text
    WHEN 'SUSPENDED' THEN 'SUSPENSION'
    WHEN 'DEFERRED' THEN 'DEFERRAL'
    WHEN 'WITHDRAWN' THEN 'WITHDRAWAL'
    WHEN 'BENEFIT_LOST' THEN 'BENEFIT_LOSS'
    WHEN 'GRADUATED' THEN 'GRADUATION'
    WHEN 'CONDONED' THEN 'CONDONATION'
  END::"BeneficiaryStatusCause";

-- DEFERRED, BENEFIT_LOST and CONDONED merge into their new status; any other
-- value keeps its name, and an unknown one fails the cast.
CREATE TYPE "BeneficiaryStatus_new" AS ENUM ('ACTIVE', 'SUSPENDED', 'WITHDRAWN', 'GRADUATED');

ALTER TABLE "beneficiaries" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "beneficiaries" ALTER COLUMN "status" TYPE "BeneficiaryStatus_new"
  USING (CASE "status"::text
    WHEN 'DEFERRED' THEN 'SUSPENDED'
    WHEN 'BENEFIT_LOST' THEN 'WITHDRAWN'
    WHEN 'CONDONED' THEN 'GRADUATED'
    ELSE "status"::text
  END)::"BeneficiaryStatus_new";
ALTER TABLE "beneficiary_status_history" ALTER COLUMN "previous_status" TYPE "BeneficiaryStatus_new"
  USING (CASE "previous_status"::text
    WHEN 'DEFERRED' THEN 'SUSPENDED'
    WHEN 'BENEFIT_LOST' THEN 'WITHDRAWN'
    WHEN 'CONDONED' THEN 'GRADUATED'
    ELSE "previous_status"::text
  END)::"BeneficiaryStatus_new";
ALTER TABLE "beneficiary_status_history" ALTER COLUMN "new_status" TYPE "BeneficiaryStatus_new"
  USING (CASE "new_status"::text
    WHEN 'DEFERRED' THEN 'SUSPENDED'
    WHEN 'BENEFIT_LOST' THEN 'WITHDRAWN'
    WHEN 'CONDONED' THEN 'GRADUATED'
    ELSE "new_status"::text
  END)::"BeneficiaryStatus_new";

ALTER TYPE "BeneficiaryStatus" RENAME TO "BeneficiaryStatus_old";
ALTER TYPE "BeneficiaryStatus_new" RENAME TO "BeneficiaryStatus";
DROP TYPE "BeneficiaryStatus_old";
ALTER TABLE "beneficiaries" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

-- Each status admits only its own causes; ACTIVE admits none. The closure of
-- condonation keeps GRADUATED and writes the cause CONDONATION.
ALTER TABLE "beneficiaries" ADD CONSTRAINT "beneficiaries_status_cause_check" CHECK (
  ("status" = 'ACTIVE' AND "status_cause" IS NULL)
  OR ("status" = 'SUSPENDED' AND "status_cause" IN ('SUSPENSION', 'DEFERRAL'))
  OR ("status" = 'WITHDRAWN' AND "status_cause" IN ('WITHDRAWAL', 'BENEFIT_LOSS'))
  OR ("status" = 'GRADUATED' AND "status_cause" IN ('GRADUATION', 'CONDONATION'))
);
ALTER TABLE "beneficiary_status_history" ADD CONSTRAINT "beneficiary_status_history_cause_check" CHECK (
  ("new_status" = 'ACTIVE' AND "cause" IS NULL)
  OR ("new_status" = 'SUSPENDED' AND "cause" IN ('SUSPENSION', 'DEFERRAL'))
  OR ("new_status" = 'WITHDRAWN' AND "cause" IN ('WITHDRAWAL', 'BENEFIT_LOSS'))
  OR ("new_status" = 'GRADUATED' AND "cause" IN ('GRADUATION', 'CONDONATION'))
);

COMMIT;
