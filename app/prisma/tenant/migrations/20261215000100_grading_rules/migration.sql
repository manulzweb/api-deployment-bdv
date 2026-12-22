-- =============================================================================
-- Rules about grades of the functional design (sections 4.6, 6 and 12) that the
-- database enforces, whoever writes: the API, a script or a direct connection.
--
-- "SET search_path FROM CURRENT" ties each function to the schema of this IES:
-- the tables without a schema are the ones of the IES being migrated.
--
-- The CHECKs are NOT VALID: rows written before these rules do not block the
-- migration, and each of them is checked the next time it changes.
-- =============================================================================

ALTER TABLE "cutoff_grades" ADD CONSTRAINT "cutoff_grades_submitted_grade_check" CHECK (
  "status" <> 'SUBMITTED' OR "not_graded" OR "grade" IS NOT NULL OR "cumulative_grade" IS NOT NULL
) NOT VALID;

-- Section 12: observations are mandatory for AT_RISK and FAILED. Checked when
-- closing, because the status is calculated before the operator writes them.
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_observations_check" CHECK (
  "status" NOT IN ('CLOSURE_REQUESTED', 'CLOSED')
  OR "academic_status" IS NULL OR "academic_status" = 'PASSED'
  OR btrim(coalesce("observations", '')) <> ''
) NOT VALID;
ALTER TABLE "tracking_records" ADD CONSTRAINT "tracking_records_return_comment_check" CHECK (
  "status" <> 'CORRECTION_PENDING' OR btrim(coalesce("return_comment", '')) <> ''
) NOT VALID;

-- Section 6 (F6 and F9): semester, exceptions and rejected plans.
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_not_promoted_check" CHECK (
  "result" <> 'NOT_PROMOTED' OR "new_semester" = "previous_semester"
) NOT VALID;
ALTER TABLE "promotions" ADD CONSTRAINT "promotions_exception_check" CHECK (
  "result" <> 'EXCEPTION_APPROVED' OR "approved_by_id" IS NOT NULL
) NOT VALID;
ALTER TABLE "condonation_plans" ADD CONSTRAINT "condonation_plans_rejected_check" CHECK (
  "status" <> 'REJECTED' OR btrim(coalesce("review_notes", '')) <> ''
) NOT VALID;

-- A beneficiary studies a program of this IES.
CREATE FUNCTION bdv_beneficiary_valid()
RETURNS trigger
LANGUAGE plpgsql
SET search_path FROM CURRENT
AS $$
BEGIN
  PERFORM public.bdv_assert_program_of_ies(NEW.program_id, public.bdv_ies_of_schema(TG_TABLE_SCHEMA));
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_beneficiaries_valid
BEFORE INSERT OR UPDATE OF program_id ON "beneficiaries"
FOR EACH ROW EXECUTE FUNCTION bdv_beneficiary_valid();

-- Tracking record: grading model of the IES, closed records and closing.
CREATE FUNCTION bdv_tracking_record_valid()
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

  IF NEW.status IN ('CLOSURE_REQUESTED', 'CLOSED') AND EXISTS (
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

CREATE TRIGGER trg_tracking_records_valid
BEFORE INSERT OR UPDATE OR DELETE ON "tracking_records"
FOR EACH ROW EXECUTE FUNCTION bdv_tracking_record_valid();

-- A grade belongs to a cutoff of the model of its tracking record: an IES that
-- chose 3 cutoffs has no fourth one to fill in.
CREATE FUNCTION bdv_cutoff_grade_valid()
RETURNS trigger
LANGUAGE plpgsql
SET search_path FROM CURRENT
AS $$
DECLARE
  v_record record;
  v_cutoff record;
  v_record_id text := CASE WHEN TG_OP = 'DELETE' THEN OLD.tracking_record_id ELSE NEW.tracking_record_id END;
BEGIN
  -- FOR SHARE: the record cannot be closed or change its model meanwhile.
  SELECT version_id, period_id, status INTO v_record
    FROM tracking_records WHERE id = v_record_id FOR SHARE;
  IF NOT FOUND THEN
    -- Deleted with its tracking record, or the foreign key will reject it.
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  PERFORM public.bdv_assert_period_not_closed(v_record.period_id, public.bdv_ies_of_schema(TG_TABLE_SCHEMA));
  IF v_record.status = 'CLOSED' THEN
    RAISE EXCEPTION 'The tracking record is closed: return it for correction before changing it';
  END IF;

  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.status = 'SUBMITTED' AND (
    TG_OP = 'DELETE'
    OR NEW.status <> 'DRAFT'
    OR btrim(coalesce(NEW.correction_reason, '')) = ''
    OR NEW.correction_reason IS NOT DISTINCT FROM OLD.correction_reason
  ) THEN
    RAISE EXCEPTION 'A submitted grade is locked: reopen it as DRAFT with a new correction_reason';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE'
    AND (NEW.tracking_record_id, NEW.component_id) <> (OLD.tracking_record_id, OLD.component_id)
  THEN
    RAISE EXCEPTION 'A grade cannot be moved to another tracking record or cutoff';
  END IF;

  SELECT c.version_id, c.position, cfg.grade_type INTO v_cutoff
    FROM public.grading_model_components c
    LEFT JOIN public.cutoff_configs cfg ON cfg.version_id = c.version_id
   WHERE c.id = NEW.component_id;
  IF v_cutoff.version_id IS DISTINCT FROM v_record.version_id THEN
    RAISE EXCEPTION 'The cutoff does not belong to the grading model of the tracking record';
  END IF;
  PERFORM public.bdv_assert_grade_in_scale(NEW.grade, v_record.version_id);
  PERFORM public.bdv_assert_grade_in_scale(NEW.cumulative_grade, v_record.version_id);

  -- The order only matters between cutoffs, not between the grades of an average.
  IF NEW.status <> 'SUBMITTED' OR v_cutoff.grade_type IS NULL THEN
    RETURN NEW;
  END IF;
  IF EXISTS (
    SELECT 1
      FROM public.grading_model_components c
     WHERE c.version_id = v_record.version_id AND c.required AND c.position < v_cutoff.position
       AND NOT EXISTS (
         SELECT 1 FROM cutoff_grades g
          WHERE g.tracking_record_id = NEW.tracking_record_id AND g.component_id = c.id
            AND g.status = 'SUBMITTED'
       )
  ) THEN
    RAISE EXCEPTION 'A cutoff cannot be skipped: submit the previous ones first';
  END IF;
  IF v_cutoff.grade_type = 'PROGRESS' AND NOT NEW.not_graded THEN
    IF NEW.progress_pct IS NULL THEN
      RAISE EXCEPTION 'The progress percentage is required by the grading model';
    END IF;
    IF EXISTS (
      SELECT 1
        FROM cutoff_grades g
        JOIN public.grading_model_components c ON c.id = g.component_id
       WHERE g.tracking_record_id = NEW.tracking_record_id AND g.id <> NEW.id AND g.status = 'SUBMITTED'
         AND ((c.position < v_cutoff.position AND g.progress_pct >= NEW.progress_pct)
           OR (c.position > v_cutoff.position AND g.progress_pct <= NEW.progress_pct))
    ) THEN
      RAISE EXCEPTION 'The progress percentage must increase from one cutoff to the next';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_cutoff_grades_valid
BEFORE INSERT OR UPDATE OR DELETE ON "cutoff_grades"
FOR EACH ROW EXECUTE FUNCTION bdv_cutoff_grade_valid();

-- Subjects, English and wellbeing are part of the record and close with it.
CREATE FUNCTION bdv_tracking_detail_valid()
RETURNS trigger
LANGUAGE plpgsql
SET search_path FROM CURRENT
AS $$
DECLARE
  v_record record;
  v_record_id text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.tracking_record_id <> OLD.tracking_record_id THEN
    RAISE EXCEPTION 'The row cannot be moved to another tracking record';
  END IF;
  v_record_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.tracking_record_id ELSE NEW.tracking_record_id END;
  SELECT version_id, period_id, status INTO v_record
    FROM tracking_records WHERE id = v_record_id FOR SHARE;
  IF FOUND THEN
    PERFORM public.bdv_assert_period_not_closed(v_record.period_id, public.bdv_ies_of_schema(TG_TABLE_SCHEMA));
    IF v_record.status = 'CLOSED' THEN
      RAISE EXCEPTION 'The tracking record is closed: return it for correction before changing it';
    END IF;
    IF TG_TABLE_NAME = 'subject_records' AND TG_OP <> 'DELETE' THEN
      PERFORM public.bdv_assert_grade_in_scale(NEW.grade, v_record.version_id);
    END IF;
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

CREATE TRIGGER trg_subject_records_valid
BEFORE INSERT OR UPDATE OR DELETE ON "subject_records"
FOR EACH ROW EXECUTE FUNCTION bdv_tracking_detail_valid();
CREATE TRIGGER trg_english_records_valid
BEFORE INSERT OR UPDATE OR DELETE ON "english_records"
FOR EACH ROW EXECUTE FUNCTION bdv_tracking_detail_valid();
CREATE TRIGGER trg_wellbeing_indicators_valid
BEFORE INSERT OR UPDATE OR DELETE ON "wellbeing_indicators"
FOR EACH ROW EXECUTE FUNCTION bdv_tracking_detail_valid();
