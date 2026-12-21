-- The follow-up board reads the alert actions of every IES (v_alert_actions).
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
    'risk_assessments', 'alerts', 'tasks', 'alert_actions'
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
