-- =============================================================================
-- Fix database triggers and consolidated views on public schema.
-- =============================================================================

-- Lock both PUBLISHED and ARCHIVED versions against edits and deletes.
-- Only a PUBLISHED -> ARCHIVED transition (updating status and updated_at) is allowed.
CREATE OR REPLACE FUNCTION bdv_grading_model_version_locked()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'DRAFT' THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;
  IF TG_OP = 'UPDATE'
    AND OLD.status = 'PUBLISHED'
    AND NEW.status = 'ARCHIVED'
    AND (to_jsonb(NEW) - 'status' - 'updated_at') = (to_jsonb(OLD) - 'status' - 'updated_at')
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'A % grading model version cannot be changed: create a new version', OLD.status;
END;
$$;

DROP TRIGGER IF EXISTS trg_grading_model_versions_locked ON "grading_model_versions";
CREATE TRIGGER trg_grading_model_versions_locked
BEFORE UPDATE OR DELETE ON "grading_model_versions"
FOR EACH ROW
EXECUTE FUNCTION bdv_grading_model_version_locked();

-- Update beneficiary_index in place on beneficiary updates so created_at is
-- preserved and user.studentId foreign keys (ON DELETE RESTRICT) are not broken.
CREATE OR REPLACE FUNCTION bdv_sync_beneficiary_index()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_ies_id text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.beneficiary_index WHERE beneficiary_id = OLD.id;
    RETURN OLD;
  END IF;

  SELECT id INTO v_ies_id FROM public.ies WHERE schema_name = TG_TABLE_SCHEMA;
  IF v_ies_id IS NULL THEN
    RAISE EXCEPTION 'Schema % does not belong to any IES', TG_TABLE_SCHEMA;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    UPDATE public.beneficiary_index
    SET beneficiary_id = NEW.id,
        document_number = NEW.document_number,
        ies_id = v_ies_id,
        updated_at = now()
    WHERE beneficiary_id = OLD.id;
    IF FOUND THEN
      RETURN NEW;
    END IF;
  END IF;

  INSERT INTO public.beneficiary_index (document_number, ies_id, beneficiary_id, updated_at)
  VALUES (NEW.document_number, v_ies_id, NEW.id, now());
  RETURN NEW;
END;
$$;

-- Include every tenant table in the Secretariat consolidated views.
CREATE OR REPLACE FUNCTION bdv_refresh_consolidated_views()
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_table text;
  v_parts text[];
  v_columns text;
  r record;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'beneficiaries', 'beneficiary_status_history', 'promotions',
    'tracking_records', 'cutoff_grades', 'subject_records',
    'english_records', 'wellbeing_indicators', 'interviews',
    'self_reports', 'condonation_plans', 'condonation_plan_versions',
    'plan_activities', 'activity_executions', 'evidences',
    'risk_assessments', 'alerts', 'tasks'
  ] LOOP
    v_parts := ARRAY[]::text[];
    FOR r IN
      SELECT i.id, i.schema_name FROM public.ies i
      WHERE i.schema_name IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM information_schema.tables t
          WHERE t.table_schema = i.schema_name AND t.table_name = v_table
        )
      ORDER BY i.schema_name
    LOOP
      SELECT string_agg(
               CASE WHEN c.data_type = 'USER-DEFINED'
                    THEN format('t.%I::text AS %I', c.column_name, c.column_name)
                    ELSE format('t.%I', c.column_name) END,
               ', ' ORDER BY c.ordinal_position)
        INTO v_columns
        FROM information_schema.columns c
       WHERE c.table_schema = r.schema_name AND c.table_name = v_table;
      IF v_columns IS NOT NULL THEN
        v_parts := v_parts || format('SELECT %L::text AS ies_id, %s FROM %I.%I t',
                                     r.id, v_columns, r.schema_name, v_table);
      END IF;
    END LOOP;

    EXECUTE format('DROP VIEW IF EXISTS public.%I', 'v_' || v_table);
    IF array_length(v_parts, 1) > 0 THEN
      EXECUTE format('CREATE VIEW public.%I WITH (security_invoker = true) AS %s',
                     'v_' || v_table, array_to_string(v_parts, ' UNION ALL '));
    END IF;
  END LOOP;
END;
$$;

SELECT public.bdv_refresh_consolidated_views();
