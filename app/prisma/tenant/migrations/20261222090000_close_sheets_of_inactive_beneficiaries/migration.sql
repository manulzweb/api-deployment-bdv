-- A beneficiary who is no longer ACTIVE (suspended, withdrawn or graduated) has
-- a pending sheet closed without grades: nothing is invented, and the sheet
-- is frozen. Reactivation returns it for correction (CLOSED to CORRECTION_PENDING,
-- already allowed). Every other rule of the trigger stays as it was.
-- Tracking record: grading model of the IES, closed records and closing.
CREATE OR REPLACE FUNCTION bdv_tracking_record_valid()
RETURNS trigger
LANGUAGE plpgsql
SET search_path FROM CURRENT
AS $$
DECLARE
  v_ies_id text := public.bdv_ies_of_schema(TG_TABLE_SCHEMA);
  v_returned text[] := ARRAY['status', 'return_comment', 'closed_at', 'updated_at'];
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM public.bdv_assert_period_not_closed(OLD.period_id, v_ies_id);
    IF OLD.status = 'CLOSED' AND (
      TG_OP = 'DELETE'
      OR NEW.status <> 'CORRECTION_PENDING'
      OR (to_jsonb(NEW) - v_returned) <> (to_jsonb(OLD) - v_returned)
    ) THEN
      RAISE EXCEPTION 'The tracking record is closed: return it for correction before changing it';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT'
    OR (NEW.version_id, NEW.program_id, NEW.period_id) <> (OLD.version_id, OLD.program_id, OLD.period_id)
  THEN
    PERFORM public.bdv_assert_period_not_closed(NEW.period_id, v_ies_id);
    PERFORM public.bdv_assert_program_of_ies(NEW.program_id, v_ies_id);
    IF NOT EXISTS (
      SELECT 1
        FROM public.ies_grading_models m
        JOIN public.academic_periods first_period ON first_period.id = m.from_period_id
        JOIN public.academic_periods record_period ON record_period.id = NEW.period_id
       WHERE m.ies_id = v_ies_id
         AND m.version_id = NEW.version_id
         AND (m.program_id IS NULL OR m.program_id = NEW.program_id)
         AND first_period.start_date <= record_period.start_date
    ) THEN
      RAISE EXCEPTION 'The grading model version is not assigned to this IES, program and period';
    END IF;
    IF EXISTS (
      SELECT 1
        FROM cutoff_grades g
        JOIN public.grading_model_components c ON c.id = g.component_id
       WHERE g.tracking_record_id = NEW.id AND c.version_id <> NEW.version_id
    ) THEN
      RAISE EXCEPTION 'The tracking record has grades of another grading model version';
    END IF;
  END IF;

  PERFORM public.bdv_assert_grade_in_scale(NEW.estimated_grade, NEW.version_id);
  PERFORM public.bdv_assert_grade_in_scale(NEW.final_grade, NEW.version_id);

  IF NEW.status IN ('CLOSURE_REQUESTED', 'CLOSED')
    AND NOT EXISTS (
      SELECT 1 FROM beneficiaries b WHERE b.id = NEW.beneficiary_id AND b.status <> 'ACTIVE'
    )
    AND EXISTS (
    SELECT 1
      FROM public.grading_model_components c
     WHERE c.version_id = NEW.version_id AND c.required
       AND NOT EXISTS (
         SELECT 1 FROM cutoff_grades g
          WHERE g.tracking_record_id = NEW.id AND g.component_id = c.id AND g.status = 'SUBMITTED'
       )
  ) THEN
    RAISE EXCEPTION 'The tracking record cannot be closed: it has pending grades';
  END IF;
  RETURN NEW;
END;
$$;
