-- ─────────────────────────────────────────────────────────────────────────────
-- Bitácora APPEND-ONLY (defensa en profundidad a nivel de PostgreSQL)
--
-- Prisma no puede expresar "solo INSERT" en el schema. Este script agrega un
-- trigger que rechaza UPDATE/DELETE/TRUNCATE sobre bitacora. Aplicarlo después
-- de `prisma migrate deploy` (o incluirlo dentro de una migración SQL).
--
--   psql "$DATABASE_URL" -f prisma/sql/bitacora_append_only.sql
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION bdv_bitacora_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'La tabla bitacora es append-only: no se permite %', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_bitacora_append_only_row ON bitacora;
CREATE TRIGGER trg_bitacora_append_only_row
BEFORE UPDATE OR DELETE ON bitacora
FOR EACH ROW
EXECUTE FUNCTION bdv_bitacora_append_only();

DROP TRIGGER IF EXISTS trg_bitacora_append_only_statement ON bitacora;
CREATE TRIGGER trg_bitacora_append_only_statement
BEFORE TRUNCATE ON bitacora
FOR EACH STATEMENT
EXECUTE FUNCTION bdv_bitacora_append_only();

-- Opcional: si la aplicación usa un rol distinto al owner de la tabla,
-- revocar explícitamente los privilegios de mutación.
-- REVOKE UPDATE, DELETE, TRUNCATE ON bitacora FROM bdv_app;
