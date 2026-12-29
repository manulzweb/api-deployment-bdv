-- The API uses an IES only once its schema was created with every migration.
-- scripts/migrate-tenants.ts sets this and nothing clears it.
ALTER TABLE public.ies ADD COLUMN schema_provisioned_at timestamptz(3);

-- IES that already work: their schema finished at least one migration.
DO $$
DECLARE
  candidate record;
  finished boolean;
BEGIN
  FOR candidate IN
    SELECT id, schema_name FROM public.ies WHERE schema_name IS NOT NULL
  LOOP
    CONTINUE WHEN to_regclass(format('%I._prisma_migrations', candidate.schema_name)) IS NULL;
    EXECUTE format(
      'SELECT EXISTS (SELECT 1 FROM %1$I._prisma_migrations WHERE finished_at IS NOT NULL)
          AND NOT EXISTS (SELECT 1 FROM %1$I._prisma_migrations
                           WHERE finished_at IS NULL AND rolled_back_at IS NULL)',
      candidate.schema_name
    ) INTO finished;
    IF finished THEN
      UPDATE public.ies SET schema_provisioned_at = now() WHERE id = candidate.id;
    END IF;
  END LOOP;
END;
$$;

-- Wakes scripts/watch-tenants.ts, which listens, when an IES asks for a schema.
CREATE FUNCTION public.bdv_notify_ies_schema()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_notify('bdv_ies_schema', '');
  RETURN NULL;
END;
$$;

CREATE TRIGGER ies_schema_requested
AFTER INSERT OR UPDATE OF schema_name ON public.ies
FOR EACH ROW
WHEN (NEW.schema_name IS NOT NULL)
EXECUTE FUNCTION public.bdv_notify_ies_schema();
