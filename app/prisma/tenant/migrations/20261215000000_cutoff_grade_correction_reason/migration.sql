-- Apart from the grading rules: if those fail, every IES schema that got this far
-- already has the same columns, which the views public.v_* need to be rebuilt.
-- Why a submitted cutoff was reopened; the audit log keeps the previous values.
ALTER TABLE "cutoff_grades" ADD COLUMN "correction_reason" TEXT;
