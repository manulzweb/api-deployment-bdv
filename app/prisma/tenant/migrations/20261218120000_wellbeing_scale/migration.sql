-- HU-12: wellbeing and life-project indicators get a scale, a fixed catalog and
-- the users who registered and last changed them. Rows written before HU-12
-- keep scale NULL and their original indicator and value: they are neither
-- deleted nor reclassified, and the checks below only apply to rows with a scale.
CREATE TYPE "WellbeingScale" AS ENUM ('LEVEL', 'NUMERIC');

ALTER TABLE "wellbeing_indicators"
  ADD COLUMN "scale" "WellbeingScale",
  ADD COLUMN "registered_by_id" TEXT,
  ADD COLUMN "updated_by_id" TEXT;

ALTER TABLE "wellbeing_indicators"
  ADD CONSTRAINT "wellbeing_indicators_registered_by_id_fkey"
    FOREIGN KEY ("registered_by_id") REFERENCES public."user"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "wellbeing_indicators_updated_by_id_fkey"
    FOREIGN KEY ("updated_by_id") REFERENCES public."user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A value is read in its own scale: LOW/MEDIUM/HIGH or an integer from 1 to 5.
ALTER TABLE "wellbeing_indicators"
  ADD CONSTRAINT "wellbeing_indicators_scale_value_check" CHECK (
    "scale" IS NULL
    OR ("scale" = 'LEVEL' AND "value" IN ('LOW', 'MEDIUM', 'HIGH'))
    OR ("scale" = 'NUMERIC' AND "value" IN ('1', '2', '3', '4', '5'))
  );

-- Indicators of the functional design (F7, section 8.1), each in its dimension.
ALTER TABLE "wellbeing_indicators"
  ADD CONSTRAINT "wellbeing_indicators_catalog_check" CHECK (
    "scale" IS NULL
    OR ("dimension" = 'WELLBEING' AND "indicator" IN ('PHYSICAL_HEALTH', 'EMOTIONAL_SOCIAL'))
    OR ("dimension" = 'LIFE_PROJECT' AND "indicator" IN ('GOALS_MOTIVATION', 'ACTION_PLAN'))
  );

ALTER TABLE "wellbeing_indicators"
  ADD CONSTRAINT "wellbeing_indicators_notes_check" CHECK (
    "scale" IS NULL OR "notes" IS NULL OR char_length("notes") BETWEEN 1 AND 1000
  );
