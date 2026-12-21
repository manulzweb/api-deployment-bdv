-- The plan has no objectives any more: its free text is the observations
-- (column "description"). The objectives of older plans are kept by moving
-- them to the observations before the column is dropped.
UPDATE "condonation_plans"
SET "description" = CASE
    WHEN "description" IS NULL OR btrim("description") = '' THEN "objectives"
    ELSE "description" || E'\n\n' || "objectives"
  END
WHERE "objectives" IS NOT NULL AND btrim("objectives") <> '';

-- AlterTable
ALTER TABLE "condonation_plans" DROP COLUMN "objectives";
