-- Simulated (fictitious) data for local development: shared "public" tables.
-- docker-compose.yml runs it after the public migrations, only when NODE_ENV is
-- development or test.
-- Insert only: fixed ids plus ON CONFLICT DO NOTHING keep restarts harmless.
-- No users: they need a password and belong to prisma/seed.ts.
BEGIN;

INSERT INTO ies (id, name, tax_id, schema_name, status, contact_info, updated_at)
VALUES
  ('sim-ies-north', 'Simulated University North', 'SIM-900001', 'ies_sim_north', 'ACTIVE',
   '{"email": "north@example.com"}', now()),
  ('sim-ies-south', 'Simulated Institute South', 'SIM-900002', 'ies_sim_south', 'ACTIVE',
   '{"email": "south@example.com"}', now())
ON CONFLICT DO NOTHING;

INSERT INTO programs (id, ies_id, name, duration_semesters, schedule, updated_at)
SELECT 'sim-prog-' || right(i.id, 5) || '-' || p.n, i.id, p.name, p.semesters,
       p.schedule::"ProgramSchedule", now()
FROM ies i
CROSS JOIN (VALUES
  (1, 'Simulated Systems Engineering', 10, 'DAY'),
  (2, 'Simulated Business Administration', 8, 'NIGHT')
) AS p (n, name, semesters, schedule)
WHERE i.id IN ('sim-ies-north', 'sim-ies-south')
ON CONFLICT DO NOTHING;

-- "SIM-" codes so that prisma/seed.ts (which upserts by code) never touches them.
-- The past periods start as SCHEDULED: a closed one takes no tracking records, so
-- 02-tenant.sql closes them after inserting theirs.
INSERT INTO academic_periods (id, code, start_date, end_date, grade_deadline,
  self_report_windows, status, updated_at)
VALUES
  ('sim-period-2025-2', 'SIM-2025-2', '2025-07-15T05:00Z', '2025-12-01T04:59Z',
   '2025-12-01T04:59Z',
   '[{"name": "September", "startDate": "2025-09-01T05:00:00.000Z", "endDate": "2025-09-15T04:59:00.000Z"}]',
   'SCHEDULED', now()),
  ('sim-period-2026-1', 'SIM-2026-1', '2026-01-20T05:00Z', '2026-06-16T04:59Z',
   '2026-06-16T04:59Z',
   '[{"name": "March", "startDate": "2026-03-01T05:00:00.000Z", "endDate": "2026-03-15T04:59:00.000Z"}]',
   'SCHEDULED', now()),
  ('sim-period-2026-2', 'SIM-2026-2', '2026-07-15T05:00Z', '2026-12-21T04:59Z',
   '2026-12-21T04:59Z',
   '[{"name": "September", "startDate": "2026-09-01T05:00:00.000Z", "endDate": "2026-09-15T04:59:00.000Z"}]',
   'OPEN', now())
ON CONFLICT DO NOTHING;

INSERT INTO period_ies_configs (id, period_id, ies_id, extended_deadline, extension_reason, updated_at)
SELECT 'sim-period-config-1', p.id, i.id, '2027-01-16T04:59Z', 'Simulated deadline extension', now()
FROM academic_periods p, ies i
WHERE p.id = 'sim-period-2026-2' AND i.id = 'sim-ies-south'
ON CONFLICT DO NOTHING;

INSERT INTO grading_models (id, code, name, model_type, updated_at)
VALUES
  ('sim-model-cutoffs', 'SIM_CUTOFFS_3', 'Simulated 3 weighted cutoffs', 'CUTOFFS', now()),
  ('sim-model-average', 'SIM_AVERAGE_3', 'Simulated average of 3 grades', 'SINGLE_GRADE', now())
ON CONFLICT DO NOTHING;

-- DRAFT: publishing requires a publishing user.
INSERT INTO grading_model_versions (id, grading_model_id, version, scale_min, scale_max,
  passing_grade, risk_threshold, periodicity, updated_at)
SELECT id || '-v1', id, 1, 0, 5, 3, 3.3, 'SEMIANNUAL', now()
FROM grading_models
WHERE id IN ('sim-model-cutoffs', 'sim-model-average')
ON CONFLICT DO NOTHING;

INSERT INTO cutoff_configs (version_id, cutoff_count, grade_type, updated_at)
SELECT id, 3, 'WEIGHTED', now()
FROM grading_model_versions WHERE id = 'sim-model-cutoffs-v1' AND status = 'DRAFT'
ON CONFLICT DO NOTHING;

INSERT INTO single_grade_configs (version_id, mode, grade_count, average_type, updated_at)
SELECT id, 'AVERAGE', 3, 'SIMPLE', now()
FROM grading_model_versions WHERE id = 'sim-model-average-v1' AND status = 'DRAFT'
ON CONFLICT DO NOTHING;

INSERT INTO grading_model_components (id, version_id, position, name, weight_pct, updated_at)
SELECT v.id || '-c' || c.position, v.id, c.position,
       CASE WHEN v.id = 'sim-model-cutoffs-v1' THEN 'Cutoff ' ELSE 'Grade ' END || c.position,
       CASE WHEN v.id = 'sim-model-cutoffs-v1' THEN c.weight END,
       now()
FROM grading_model_versions v
CROSS JOIN (VALUES (1, 30), (2, 30), (3, 40)) AS c (position, weight)
WHERE v.id IN ('sim-model-cutoffs-v1', 'sim-model-average-v1') AND v.status = 'DRAFT'
ON CONFLICT DO NOTHING;

INSERT INTO promotion_rules (id, indicator, operator, value, updated_at)
VALUES
  ('sim-promotion-rule-1', 'final_grade', '>=', 3, now()),
  ('sim-promotion-rule-2', 'failed_subjects', '<=', 2, now())
ON CONFLICT DO NOTHING;

INSERT INTO risk_rules (id, dimension, indicator, operator, value, level, updated_at)
VALUES
  ('sim-risk-rule-1', 'ACADEMIC', 'estimated_grade', '<', 3, 'HIGH', now()),
  ('sim-risk-rule-2', 'ACADEMIC', 'estimated_grade', '<', 3.3, 'MODERATE', now())
ON CONFLICT DO NOTHING;

INSERT INTO self_report_forms (id, version, questions)
VALUES ('sim-form-1', 1,
  '[{"id": "mood", "text": "How has your semester been?", "type": "text"}]')
ON CONFLICT DO NOTHING;

INSERT INTO activity_catalog (id, name, is_other)
VALUES
  ('sim-activity-1', 'Simulated community tutoring', false),
  ('sim-activity-2', 'Simulated environmental volunteering', false),
  ('sim-activity-3', 'Other', true)
ON CONFLICT DO NOTHING;

COMMIT;
