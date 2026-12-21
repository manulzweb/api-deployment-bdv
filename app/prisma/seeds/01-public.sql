-- Public institutional data and synthetic demo scenarios. See specs/seeders.md.
BEGIN;

INSERT INTO ies (id, name, tax_id, schema_name, status, contact_info, updated_at)
SELECT 'bdv-' || tag, name, nit, 'ies_bdv_' || tag, 'ACTIVE',
       jsonb_build_object('contactName', office, 'email', email, 'phone', phone,
                         'address', address, 'website', 'https://www.' || tag || '.edu.co'), now()
FROM (VALUES
 ('uninorte','Universidad del Norte','890101681-9','Admisiones','admision@uninorte.edu.co','+576053509342','Km 5 vía Puerto Colombia'),
 ('unisimon','Universidad Simón Bolívar','890104633-9','Admisiones','admisiones.usb@unisimon.edu.co','+576053444333','Carrera 59 # 59-65, Barranquilla'),
 ('unilibre','Universidad Libre - Seccional Barranquilla','860013798-5','Facultad de Derecho','infoderecho.baq@unilibre.edu.co','+576053851057','Km 7 antigua vía Puerto Colombia'),
 ('cuc','Universidad de la Costa','890104530-9','Admisiones','admisiones@cuc.edu.co','+576053198929','Calle 58 # 55-66, Barranquilla')
) AS campus(tag,name,nit,office,email,phone,address)
ON CONFLICT DO NOTHING;

INSERT INTO programs (id, ies_id, name, duration_semesters, schedule, active, updated_at)
SELECT i.id || '-' || p.position, i.id, p.name, p.duration, 'DAY', p.position <= 3, now()
FROM (VALUES
 ('uninorte',10,10,10,8,'Psicología',10),
 ('unisimon',9,9,9,9,'Psicología',9),
 ('unilibre',10,8,8,8,'Medicina',12),
 ('cuc',10,8,10,8,'Psicología',10)
) AS campus(tag,law,industrial,systems,accounting,other,other_duration)
JOIN ies i ON i.id = 'bdv-' || tag AND i.schema_name = 'ies_bdv_' || tag
CROSS JOIN LATERAL (VALUES
 (1,'Derecho',law),(2,other,other_duration),(3,'Ingeniería Industrial',industrial),
 (4,'Contaduría Pública',accounting),(5,'Ingeniería de Sistemas',systems)
) AS p(position,name,duration)
ON CONFLICT DO NOTHING;

-- The past periods start as SCHEDULED: a closed one takes no tracking records, so
-- 02-tenant.sql closes them after inserting theirs.
INSERT INTO academic_periods (id, code, start_date, end_date, grade_deadline,
  self_report_windows, status, updated_at)
VALUES
  ('sim-period-2025-2', '2025-2', '2025-07-15T05:00Z', '2025-12-01T04:59Z',
   '2025-12-08T04:59Z',
   '[{"name": "September", "startDate": "2025-09-01T05:00:00.000Z", "endDate": "2025-09-15T04:59:00.000Z"}]',
   'SCHEDULED', now()),
  ('sim-period-2026-1', '2026-1', '2026-01-20T05:00Z', '2026-06-16T04:59Z',
   '2026-06-23T04:59Z',
   '[{"name": "March", "startDate": "2026-03-01T05:00:00.000Z", "endDate": "2026-03-15T04:59:00.000Z"}]',
   'SCHEDULED', now()),
  ('sim-period-2027-1','2027-1','2027-01-25T05:00Z','2027-07-01T04:59Z','2027-07-08T04:59Z','[]','SCHEDULED',now()),
  ('sim-period-2026-2', '2026-2', '2026-07-15T05:00Z', '2026-12-21T04:59Z',
   '2026-12-28T04:59Z',
   '[{"name": "September", "startDate": "2026-09-01T05:00:00.000Z", "endDate": "2026-09-15T04:59:00.000Z"},{"name":"December","startDate":"2026-12-01T05:00:00.000Z","endDate":"2026-12-21T04:59:00.000Z"}]',
   'OPEN', now())
ON CONFLICT DO NOTHING;

INSERT INTO period_ies_configs (id, period_id, ies_id, extended_deadline, extension_reason, updated_at)
SELECT 'sim-period-config-1', p.id, i.id, '2027-01-16T04:59Z', 'Extended clinical and academic review', now()
FROM academic_periods p, ies i
WHERE p.id = 'sim-period-2026-2' AND i.id = 'bdv-cuc'
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE demo_models (tag text, label text, weights int[]) ON COMMIT DROP;
INSERT INTO demo_models VALUES
 ('uninorte','Uninorte · Course assessment (demo)',ARRAY[25,35,40]),
 ('unisimon','Simón Bolívar · Semester assessment',ARRAY[30,30,40]),
 ('unilibre','Libre · Partial and final exams',ARRAY[30,30,40]),
 ('cuc','CUC · Academic and generic competencies',ARRAY[30,30,30,10]);

INSERT INTO grading_models (id, code, name, model_type, updated_at)
SELECT 'bdv-model-' || tag, upper(tag) || '_2026', label, 'CUTOFFS', now()
FROM demo_models ON CONFLICT DO NOTHING;

INSERT INTO grading_model_versions (id, grading_model_id, version, scale_min, scale_max,
  passing_grade, risk_threshold, periodicity, updated_at)
SELECT 'bdv-version-' || tag,'bdv-model-' || tag,1,0,5,3,3.3,'SEMIANNUAL',now()
FROM demo_models ON CONFLICT DO NOTHING;

INSERT INTO cutoff_configs (version_id, cutoff_count, grade_type, updated_at)
SELECT v.id, cardinality(weights), 'WEIGHTED', now()
FROM demo_models JOIN grading_model_versions v ON v.id = 'bdv-version-' || tag
WHERE v.status = 'DRAFT' ON CONFLICT DO NOTHING;

INSERT INTO grading_model_components (id, version_id, position, name, weight_pct, updated_at)
SELECT v.id || '-c' || n, v.id, n,
       CASE WHEN n = 4 THEN 'Generic competencies' ELSE 'Assessment ' || n END, weights[n], now()
FROM demo_models JOIN grading_model_versions v ON v.id = 'bdv-version-' || tag
CROSS JOIN LATERAL generate_subscripts(weights,1) AS n
WHERE v.status = 'DRAFT' ON CONFLICT DO NOTHING;

INSERT INTO promotion_rules (id, indicator, operator, value, updated_at)
VALUES
  ('sim-promotion-rule-1', 'final_grade', '>=', 3, now()),
  ('sim-promotion-rule-2', 'failed_subjects', '<=', 2, now())
ON CONFLICT DO NOTHING;

INSERT INTO risk_rules (id, dimension, indicator, operator, value, level, updated_at)
VALUES
  ('sim-risk-rule-1', 'ACADEMIC', 'normalized_grade', '<', 60, 'HIGH', now()),
  ('sim-risk-rule-2', 'ACADEMIC', 'normalized_grade', '<', 66, 'MODERATE', now()),
  ('sim-risk-rule-3', 'ACADEMIC', 'normalized_grade', '<', 90, 'LOW', now())
ON CONFLICT DO NOTHING;

INSERT INTO self_report_forms (id, version, questions)
VALUES ('sim-form-1', 1,
  '[{"id": "mood", "text": "How has your semester been?", "type": "text"}]')
ON CONFLICT DO NOTHING;

-- DEMO scoring of the question bank (HU-14), for development and tests only:
-- it is NOT the official scale, which is pending approval. Only empty scores
-- are filled, so an approved scoring loaded later is never overwritten.
-- Scale 0 to 4: frequency from "Siempre" (4) to "Nunca" (0), intensity
-- "Mucho" 4, "Bastante" 3, "Regular" 1, and binary "Sí" 4, "No" 0, except Q17
-- ("necesito más apoyo emocional"), scored in reverse.
UPDATE self_report_options o
SET score = CASE
      WHEN o.question_id = 'srq-17' THEN 4 - d.score
      ELSE d.score
    END,
    updated_at = now()
FROM (VALUES
  ('ALWAYS', 4), ('FREQUENTLY', 3), ('SOMETIMES', 2), ('RARELY', 1), ('NEVER', 0),
  ('A_LOT', 4), ('QUITE_A_LOT', 3), ('FAIR', 1),
  ('YES', 4), ('NO', 0)
) AS d (value, score), self_report_questions q
WHERE q.id = o.question_id AND q.scored AND o.value = d.value AND o.score IS NULL;

-- DEMO form version with the 26 questions of the bank and DEMO trend bands
-- on the 0 to 4 scale above (not the official thresholds). Like a version the
-- API publishes, it keeps a copy of each question as the bank has it now
-- (text, options and scores), so later changes to the bank do not reach it.
-- Version 2 keeps the simulated version 1 (old format) as history.
INSERT INTO self_report_forms (id, version, questions, trend_bands, active)
SELECT 'sim-form-2', 2,
       jsonb_agg(jsonb_build_object(
         'questionId', q.id, 'code', q.code, 'text', q.text,
         'responseType', q.response_type, 'required', q.required,
         'scored', q.scored, 'displayOrder', q.display_order,
         'conditionOptionId', q.condition_option_id,
         'options', coalesce((
           SELECT jsonb_agg(jsonb_build_object(
                    'id', o.id, 'label', o.label, 'value', o.value,
                    'score', o.score, 'displayOrder', o.display_order)
                  ORDER BY o.display_order)
           FROM self_report_options o WHERE o.question_id = q.id), '[]'::jsonb))
         ORDER BY q.display_order),
       '[{"trend": "ON_ALERT", "minimum": 0}, {"trend": "NEUTRAL", "minimum": 1.5},
         {"trend": "POSITIVE", "minimum": 2.5}, {"trend": "VERY_POSITIVE", "minimum": 3.5}]',
       true
FROM self_report_questions q
HAVING count(*) > 0
ON CONFLICT DO NOTHING;

INSERT INTO activity_catalog (id, name, is_other)
VALUES
  ('sim-activity-1', 'community tutoring', false),
  ('sim-activity-2', 'environmental volunteering', false),
  ('sim-activity-3', 'Other', true)
ON CONFLICT DO NOTHING;

-- Activity catalog of the condonation plan (HU-15, functional design F9). The
-- names are the ones the program uses; "Otra" asks for a description. Rows
-- already seeded are updated, and items that left the list are deactivated
-- (plans keep pointing at them), never deleted.
INSERT INTO activity_catalog (id, name, is_other, active)
VALUES
  ('activity-workshops', 'Talleres', false, true),
  ('activity-fairs', 'Ferias', false, true),
  ('activity-support-days', 'Jornadas de apoyo', false, true),
  ('activity-academic-project', 'Presentación de proyecto académico', false, true),
  ('activity-research-groups', 'Semilleros', false, true),
  ('activity-foundations', 'Fundaciones', false, true),
  ('activity-other', 'Otra', true, true)
ON CONFLICT (id) DO UPDATE
  SET name = EXCLUDED.name, is_other = EXCLUDED.is_other, active = true;

UPDATE activity_catalog SET active = false
WHERE id IN ('sim-activity-1', 'sim-activity-2', 'sim-activity-3',
  'activity-volunteering', 'activity-tutoring', 'activity-social-service');

COMMIT;
