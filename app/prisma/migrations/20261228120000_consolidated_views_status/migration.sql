-- An IES whose schema is being migrated, or failed to, is left out of the
-- consolidated views, so it cannot break or hide the data of the others.
ALTER TABLE public.ies ADD COLUMN schema_unavailable_since timestamptz(3);

-- Tenant tables with a consolidated view public.v_<table>.
CREATE FUNCTION public.bdv_consolidated_tables()
RETURNS text[]
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT ARRAY[
    'beneficiaries', 'beneficiary_status_history', 'promotions',
    'tracking_records', 'cutoff_grades', 'subject_records',
    'english_records', 'wellbeing_indicators', 'interviews',
    'self_reports', 'condonation_plans', 'condonation_plan_versions',
    'plan_activities', 'activity_executions', 'evidences',
    'risk_assessments', 'alerts', 'tasks', 'alert_actions'
  ];
$$;

-- IES with tables that their consolidated view does not read. It looks at what
-- each view really depends on, so a view that is missing also counts.
CREATE FUNCTION public.bdv_ies_missing_from_views()
RETURNS SETOF text
LANGUAGE sql
STABLE
AS $$
  SELECT i.id
    FROM public.ies i
    JOIN pg_catalog.pg_namespace n ON n.nspname = i.schema_name
   WHERE EXISTS (
     SELECT 1 FROM pg_catalog.pg_class t
      WHERE t.relnamespace = n.oid
        AND t.relkind = 'r'
        AND t.relname = ANY (public.bdv_consolidated_tables())
        AND NOT EXISTS (
          SELECT 1
            FROM pg_catalog.pg_depend d
            JOIN pg_catalog.pg_rewrite w ON w.oid = d.objid
            JOIN pg_catalog.pg_class v ON v.oid = w.ev_class
           WHERE d.classid = 'pg_catalog.pg_rewrite'::regclass
             AND d.refclassid = 'pg_catalog.pg_class'::regclass
             AND d.refobjid = t.oid
             AND v.relnamespace = 'public'::regnamespace
             AND v.relname = 'v_' || t.relname));
$$;

-- Same function as before, without the IES marked as unavailable. It is not
-- called here: scripts/migrate-tenants.ts rebuilds the views when needed.
CREATE OR REPLACE FUNCTION public.bdv_refresh_consolidated_views()
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_table text;
  v_parts text[];
  v_columns text;
  r record;
BEGIN
  FOREACH v_table IN ARRAY public.bdv_consolidated_tables() LOOP
    v_parts := ARRAY[]::text[];
    FOR r IN
      SELECT i.id, i.schema_name FROM public.ies i
      WHERE i.schema_name IS NOT NULL
        AND i.schema_unavailable_since IS NULL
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
