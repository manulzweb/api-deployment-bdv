-- With no IES there was no view at all, and every consolidated query failed.
-- The empty schema bdv_template, kept by scripts/migrate-tenants.ts, gives the
-- views their columns until the first IES joins them.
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
      WITH read AS (
        SELECT i.id, i.schema_name::text AS schema_name FROM public.ies i
        WHERE i.schema_name IS NOT NULL
          AND i.schema_unavailable_since IS NULL
          AND EXISTS (
            SELECT 1 FROM information_schema.tables t
            WHERE t.table_schema = i.schema_name AND t.table_name = v_table
          )
      )
      SELECT id, schema_name FROM read
      UNION ALL
      SELECT NULL, 'bdv_template'
      WHERE NOT EXISTS (SELECT 1 FROM read)
      ORDER BY schema_name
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
        -- The template holds no rows; WHERE keeps it that way.
        v_parts := v_parts || format('SELECT %L::text AS ies_id, %s FROM %I.%I t%s',
                                     r.id, v_columns, r.schema_name, v_table,
                                     CASE WHEN r.id IS NULL THEN ' WHERE false' ELSE '' END);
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
