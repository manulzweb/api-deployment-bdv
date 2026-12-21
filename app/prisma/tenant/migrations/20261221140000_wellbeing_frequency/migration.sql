ALTER TABLE wellbeing_indicators ADD COLUMN cycle INTEGER NOT NULL DEFAULT 1 CHECK (cycle >= 1);
CREATE UNIQUE INDEX wellbeing_record_indicator_cycle_key ON wellbeing_indicators(tracking_record_id, indicator, cycle);
DROP INDEX wellbeing_indicators_tracking_record_id_indicator_key;

CREATE TABLE wellbeing_frequencies (
  tracking_record_id TEXT PRIMARY KEY REFERENCES tracking_records(id) ON DELETE CASCADE,
  months INTEGER NOT NULL CHECK (months BETWEEN 1 AND 12)
);
