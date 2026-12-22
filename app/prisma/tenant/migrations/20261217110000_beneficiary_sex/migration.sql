-- Store the beneficiary's sex for dashboard segmentation. Existing rows stay
-- explicitly unknown; an empty value is never inferred from the person's name.
CREATE TYPE "BeneficiarySex" AS ENUM (
  'FEMALE',
  'MALE',
  'OTHER',
  'NOT_REPORTED'
);

ALTER TABLE "beneficiaries"
  ADD COLUMN "sex" "BeneficiarySex" NOT NULL DEFAULT 'NOT_REPORTED';
