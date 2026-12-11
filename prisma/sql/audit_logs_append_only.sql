-- ─────────────────────────────────────────────────────────────────────────────
-- APPEND-ONLY audit log (defense in depth at the PostgreSQL level)
--
-- Prisma cannot express "INSERT only" in the schema. This script adds a trigger
-- that rejects UPDATE/DELETE/TRUNCATE on audit_logs. Run it after
-- `prisma migrate deploy` (or include it inside a SQL migration).
--
--   psql "$DATABASE_URL" -f prisma/sql/audit_logs_append_only.sql
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION bdv_audit_logs_append_only()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'The audit_logs table is append-only: % is not allowed', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_append_only_row ON audit_logs;
CREATE TRIGGER trg_audit_logs_append_only_row
BEFORE UPDATE OR DELETE ON audit_logs
FOR EACH ROW
EXECUTE FUNCTION bdv_audit_logs_append_only();

DROP TRIGGER IF EXISTS trg_audit_logs_append_only_statement ON audit_logs;
CREATE TRIGGER trg_audit_logs_append_only_statement
BEFORE TRUNCATE ON audit_logs
FOR EACH STATEMENT
EXECUTE FUNCTION bdv_audit_logs_append_only();

-- Optional: if the application uses a role other than the table owner,
-- explicitly revoke mutation privileges.
-- REVOKE UPDATE, DELETE, TRUNCATE ON audit_logs FROM bdv_app;
