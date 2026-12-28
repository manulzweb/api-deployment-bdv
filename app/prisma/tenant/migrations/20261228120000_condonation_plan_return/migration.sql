-- HU-15: a rejected plan reaches the student only when the operator returns it.
-- RETURNED waits for the student and CORRECTED for the operator.
ALTER TYPE "CondonationPlanStatus" ADD VALUE 'RETURNED';
ALTER TYPE "CondonationPlanStatus" ADD VALUE 'CORRECTED';
