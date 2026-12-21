-- Plans no longer ask for objectives. The column stays so older plans keep
-- their text.
ALTER TABLE condonation_plans ALTER COLUMN objectives DROP NOT NULL;
