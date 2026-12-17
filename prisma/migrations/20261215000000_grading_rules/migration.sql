-- =============================================================================
-- Grading rules of the functional design (sections 4.2, 4.6, 6 and 12) that the
-- database enforces, whoever writes: the API, a script or a direct connection.
-- The rules about grades are in the tenant migration with the same name.
-- =============================================================================

-- Section 4.2: an IES chooses from 1 to 6 cutoffs. The CHECKs of these rules are
-- NOT VALID: enforced on every new or changed row without scanning old ones.
ALTER TABLE "cutoff_configs" DROP CONSTRAINT "cutoff_configs_count_check";
ALTER TABLE "cutoff_configs" ADD CONSTRAINT "cutoff_configs_count_check" CHECK ("cutoff_count" BETWEEN 1 AND 6) NOT VALID;
ALTER TABLE "grading_model_components" DROP CONSTRAINT "grading_model_components_position_check";
ALTER TABLE "grading_model_components" ADD CONSTRAINT "grading_model_components_position_check" CHECK ("position" BETWEEN 1 AND 6) NOT VALID;

-- The cutoffs and the configuration of a version are frozen with it.
CREATE FUNCTION bdv_grading_model_parts_locked()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_status public."GradingModelVersionStatus";
BEGIN
  -- FOR SHARE waits for a publication in progress, so no cutoff slips in.
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    SELECT status INTO v_status FROM public.grading_model_versions WHERE id = OLD.version_id FOR SHARE;
    -- No row: the DRAFT version itself is being deleted.
    IF v_status <> 'DRAFT' THEN
      RAISE EXCEPTION 'The % of a % grading model version cannot be changed: create a new version',
        TG_TABLE_NAME, v_status;
    END IF;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    SELECT status INTO v_status FROM public.grading_model_versions WHERE id = NEW.version_id FOR SHARE;
    IF v_status <> 'DRAFT' THEN
      RAISE EXCEPTION 'The % of a % grading model version cannot be changed: create a new version',
        TG_TABLE_NAME, v_status;
    END IF;
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;

CREATE TRIGGER trg_grading_model_components_locked
BEFORE INSERT OR UPDATE OR DELETE ON "grading_model_components"
FOR EACH ROW EXECUTE FUNCTION bdv_grading_model_parts_locked();
CREATE TRIGGER trg_cutoff_configs_locked
BEFORE INSERT OR UPDATE OR DELETE ON "cutoff_configs"
FOR EACH ROW EXECUTE FUNCTION bdv_grading_model_parts_locked();
CREATE TRIGGER trg_single_grade_configs_locked
BEFORE INSERT OR UPDATE OR DELETE ON "single_grade_configs"
FOR EACH ROW EXECUTE FUNCTION bdv_grading_model_parts_locked();

-- The type (cutoffs or single grade) is part of what was published.
CREATE FUNCTION bdv_grading_model_type_locked()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.grading_model_versions
    WHERE grading_model_id = OLD.id AND status <> 'DRAFT'
  ) THEN
    RAISE EXCEPTION 'The type of a grading model with published versions cannot be changed';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_grading_models_type_locked
BEFORE UPDATE ON "grading_models"
FOR EACH ROW WHEN (OLD.model_type IS DISTINCT FROM NEW.model_type)
EXECUTE FUNCTION bdv_grading_model_type_locked();

-- Sections 6 (F1) and 12: a version is published only when it is complete: it
-- has exactly the cutoffs (or grades) it declares and their weights add up to
-- 100. Weights are mandatory in weighted models and optional in the others,
-- but never partial. The version must be created as DRAFT first.
CREATE FUNCTION bdv_grading_model_version_publishable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_type public."GradingModelType";
  v_expected integer;
  v_weighted boolean;
  v_count integer;
  v_last integer;
  v_weights integer;
  v_total numeric;
BEGIN
  SELECT model_type INTO v_type FROM public.grading_models WHERE id = NEW.grading_model_id FOR SHARE;
  IF v_type = 'CUTOFFS' THEN
    SELECT cutoff_count, grade_type = 'WEIGHTED' INTO v_expected, v_weighted
      FROM public.cutoff_configs WHERE version_id = NEW.id;
  ELSE
    SELECT grade_count, average_type IS NOT DISTINCT FROM 'WEIGHTED' INTO v_expected, v_weighted
      FROM public.single_grade_configs WHERE version_id = NEW.id;
  END IF;
  IF v_expected IS NULL THEN
    RAISE EXCEPTION 'The grading model version cannot be published without its % configuration', v_type;
  END IF;

  SELECT count(*), max(position), count(weight_pct), sum(weight_pct)
    INTO v_count, v_last, v_weights, v_total
    FROM public.grading_model_components WHERE version_id = NEW.id;
  IF v_count <> v_expected OR v_last <> v_expected THEN
    RAISE EXCEPTION 'The grading model version declares % components and has %', v_expected, v_count;
  END IF;
  IF (v_weighted OR v_weights > 0) AND (v_weights <> v_count OR v_total <> 100) THEN
    RAISE EXCEPTION 'The weights of the grading model version must add up to 100';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_grading_model_versions_publishable_insert
BEFORE INSERT ON "grading_model_versions"
FOR EACH ROW WHEN (NEW.status <> 'DRAFT')
EXECUTE FUNCTION bdv_grading_model_version_publishable();
CREATE TRIGGER trg_grading_model_versions_publishable_update
BEFORE UPDATE ON "grading_model_versions"
FOR EACH ROW WHEN (OLD.status = 'DRAFT' AND NEW.status <> 'DRAFT')
EXECUTE FUNCTION bdv_grading_model_version_publishable();

-- An IES only uses published versions, and only for its own programs.
CREATE FUNCTION bdv_ies_grading_model_valid()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR NEW.version_id <> OLD.version_id) AND NOT EXISTS (
    SELECT 1 FROM public.grading_model_versions WHERE id = NEW.version_id AND status = 'PUBLISHED'
  ) THEN
    RAISE EXCEPTION 'Only a PUBLISHED grading model version can be assigned to an IES';
  END IF;
  IF NEW.program_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.programs WHERE id = NEW.program_id AND ies_id = NEW.ies_id
  ) THEN
    RAISE EXCEPTION 'The program does not belong to the IES';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_ies_grading_models_valid
BEFORE INSERT OR UPDATE ON "ies_grading_models"
FOR EACH ROW EXECUTE FUNCTION bdv_ies_grading_model_valid();

-- -----------------------------------------------------------------------------
-- Helpers for the triggers of the IES schemas.
-- -----------------------------------------------------------------------------

-- IES that owns a schema.
CREATE FUNCTION bdv_ies_of_schema(p_schema text)
RETURNS text
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_ies_id text;
BEGIN
  SELECT id INTO v_ies_id FROM public.ies WHERE schema_name = p_schema;
  IF v_ies_id IS NULL THEN
    RAISE EXCEPTION 'Schema % does not belong to any IES', p_schema;
  END IF;
  RETURN v_ies_id;
END;
$$;

-- Section 12: a closed period (for everyone or for this IES) is not modified
-- until it is reopened.
CREATE FUNCTION bdv_assert_period_not_closed(p_period_id text, p_ies_id text)
RETURNS void
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.academic_periods WHERE id = p_period_id AND status = 'CLOSED')
    OR EXISTS (SELECT 1 FROM public.period_ies_configs
               WHERE period_id = p_period_id AND ies_id = p_ies_id AND closed)
  THEN
    RAISE EXCEPTION 'The academic period is closed: reopen it before changing its records';
  END IF;
END;
$$;

CREATE FUNCTION bdv_assert_program_of_ies(p_program_id text, p_ies_id text)
RETURNS void
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.programs WHERE id = p_program_id AND ies_id = p_ies_id) THEN
    RAISE EXCEPTION 'The program does not belong to the IES';
  END IF;
END;
$$;

CREATE FUNCTION bdv_assert_grade_in_scale(p_grade numeric, p_version_id text)
RETURNS void
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_min numeric;
  v_max numeric;
BEGIN
  IF p_grade IS NULL THEN
    RETURN;
  END IF;
  SELECT scale_min, scale_max INTO v_min, v_max
    FROM public.grading_model_versions WHERE id = p_version_id;
  IF p_grade NOT BETWEEN v_min AND v_max THEN
    RAISE EXCEPTION 'The grade % is out of the scale of the grading model (% to %)', p_grade, v_min, v_max;
  END IF;
END;
$$;
