-- HU-21: validates the checks that 20261214120000 added NOT VALID.
-- VALIDATE CONSTRAINT takes a SHARE UPDATE EXCLUSIVE lock: reads and writes go on.
-- A check is validated only when no row breaks it. Otherwise it stays NOT VALID,
-- still enforced on every new or changed row, and the migration raises a WARNING
-- instead of failing the deploy: fix those rows and run the VALIDATE by hand.
DO $$
DECLARE
  rule RECORD;
  broken BIGINT;
BEGIN
  FOR rule IN
    SELECT con.conname AS name, pg_get_constraintdef(con.oid) AS definition
    FROM pg_constraint con
    WHERE con.conrelid = '"user"'::regclass
      AND con.contype = 'c'
      AND NOT con.convalidated
      AND con.conname IN ('user_status_check', 'user_role_check', 'user_role_scope_check')
  LOOP
    -- pg_get_constraintdef gives "CHECK (<expression>) NOT VALID".
    EXECUTE format(
      'SELECT count(*) FROM "user" WHERE (%s) IS FALSE',
      regexp_replace(rule.definition, '^CHECK \((.*)\)( NOT VALID)?$', '\1')
    ) INTO broken;

    IF broken = 0 THEN
      EXECUTE format('ALTER TABLE "user" VALIDATE CONSTRAINT %I', rule.name);
    ELSE
      RAISE WARNING '% user rows break %; it stays NOT VALID.', broken, rule.name;
    END IF;
  END LOOP;
END $$;
