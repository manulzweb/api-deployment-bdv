-- Only named demo tenants may receive synthetic records.
-- One year of use: 450 beneficiaries, two closed periods and the open one. Each
-- student has a fixed profile; the risk of the open period is calculated by the
-- risk engine from these sources, not written here. See specs/seeders.md.
BEGIN;
CREATE TEMP TABLE demo_campuses ON COMMIT DROP AS
SELECT i.id, i.schema_name, i.tax_id, d.*
FROM (VALUES
  -- tag, students, active, base, operator,
  -- inactive without data, inactive at minimal risk,
  -- failed, on alert, at risk, neutral, minimal,
  -- pending sheets, missing reports,
  -- plans in review, rejected plans, plans in progress, approved plans
  ('uninorte',150,134,1000,'Valentina Castro',6,5,12,1,20,7,53,6,7,14,2,38,6),
  ('unisimon',120,107,2000,'Juan Esteban Ruiz',5,4,7,1,16,6,42,11,6,11,2,30,5),
  ('unilibre',100,89,3000,'Laura Herrera',4,4,4,1,10,4,36,7,4,9,1,26,4),
  ('cuc',80,70,4000,'Camilo Vargas',3,3,1,0,7,2,27,2,3,8,1,20,3)
) AS d(tag,students,active,base,operator_name,no_data,inactive_minimal,failed,on_alert,
       at_risk,neutral,minimal,pending,missing_reports,in_review,rejected,in_progress,approved)
JOIN public.ies i ON i.id = 'bdv-' || d.tag AND i.schema_name = 'ies_bdv_' || d.tag;

-- Profile of each student. `slot` spreads the active ones over the profiles.
CREATE TEMP TABLE demo_students ON COMMIT DROP AS
SELECT c.tag, n, 'sim-ben-' || c.tag || '-' || n AS id, n <= c.active AS active,
  CASE
    WHEN n <= c.active THEN
      CASE
        WHEN x.slot < c.failed THEN 'FAILED'
        WHEN x.slot < c.failed + c.on_alert THEN 'ON_ALERT'
        WHEN x.slot < c.failed + c.on_alert + c.at_risk THEN 'AT_RISK'
        WHEN x.slot < c.failed + c.on_alert + c.at_risk + c.neutral THEN 'NEUTRAL'
        WHEN x.slot < c.failed + c.on_alert + c.at_risk + c.neutral + c.minimal THEN 'MINIMAL'
        ELSE 'LOW'
      END
    WHEN n - c.active <= c.no_data THEN 'NO_DATA'
    WHEN n - c.active <= c.no_data + c.inactive_minimal THEN 'MINIMAL'
    ELSE 'LOW'
  END AS profile,
  x.slot,
  n <= c.active AND (n * 11) % c.active < c.pending AS pending,
  false AS missing_report
FROM demo_campuses c
CROSS JOIN LATERAL generate_series(1, c.students) AS n
CROSS JOIN LATERAL (SELECT (n * 37) % c.active AS slot) x;

-- A few low-risk students miss the December self-report: their September one
-- gives the same level.
UPDATE demo_students d SET missing_report = true
FROM (
  SELECT id, tag, row_number() OVER (PARTITION BY tag ORDER BY (n * 13) % 101, n) AS position
  FROM demo_students WHERE active AND profile = 'LOW'
) x, demo_campuses c
WHERE x.id = d.id AND c.tag = x.tag AND x.position <= c.missing_reports;

-- Normalized grade (0 to 100) of the open period.
ALTER TABLE demo_students ADD COLUMN score int;
UPDATE demo_students SET score = CASE profile
  WHEN 'MINIMAL' THEN 90 + n % 5
  WHEN 'FAILED' THEN 44 + n % 13
  WHEN 'AT_RISK' THEN 66 + n % 9
  WHEN 'NEUTRAL' THEN 80 + n % 5
  WHEN 'ON_ALERT' THEN 80 + n % 5
  ELSE 76 + n % 9
END;

-- Overall level of the period before, to give the open one a trend: one in seven
-- was one level worse (improving) and one in eleven one level better.
ALTER TABLE demo_students ADD COLUMN previous_level int;
UPDATE demo_students SET previous_level = greatest(0, least(3,
  CASE profile WHEN 'MINIMAL' THEN 0 WHEN 'AT_RISK' THEN 2 WHEN 'NEUTRAL' THEN 2
    WHEN 'FAILED' THEN 3 WHEN 'ON_ALERT' THEN 3 ELSE 1 END
  + CASE WHEN n % 7 = 0 THEN 1 WHEN n % 11 = 0 THEN -1 ELSE 0 END));

INSERT INTO "user" (id, name, email, "emailVerified", role, "iesId")
SELECT 'sim-operator-' || tag, operator_name, 'operator.' || tag || '@example.com', true, 'IES_OPERATOR', id
FROM demo_campuses
WHERE EXISTS (SELECT 1 FROM "user" WHERE email = 'admin@example.com')
ON CONFLICT DO NOTHING;

UPDATE grading_model_versions v
SET status = 'PUBLISHED', published_by_id = u.id, published_at = now(), updated_at = now()
FROM demo_campuses d, "user" u
WHERE v.id = 'bdv-version-' || d.tag AND v.status = 'DRAFT' AND u.email = 'admin@example.com';

INSERT INTO ies_grading_models (id, ies_id, version_id, from_period_id, reason, registered_by_id)
SELECT 'sim-assignment-' || i.schema_name, i.id, v.id, 'sim-period-2025-2',
       'assignment', u.id
FROM demo_campuses i
JOIN grading_models m ON m.id = 'bdv-model-' || i.tag
JOIN grading_model_versions v
  ON v.grading_model_id = m.id AND v.version = 1 AND v.status = 'PUBLISHED'
JOIN "user" u ON u.email = 'admin@example.com'
WHERE NOT EXISTS (
    SELECT 1 FROM ies_grading_models a WHERE a.id = 'sim-assignment-' || i.schema_name)
ON CONFLICT DO NOTHING;

-- Tracking records created by this run: only they receive details and get closed.
CREATE TEMP TABLE seed_new_records (id text PRIMARY KEY) ON COMMIT DROP;

DO $$
DECLARE
  v_ies record;
  v_tag text;
  v_admin text := (SELECT id FROM public."user" WHERE email = 'admin@example.com');
  v_supervisor text := (SELECT id FROM public."user" WHERE email = 'supervisor@example.com');
  v_operator text;
  v_seeded boolean := false;
  v_position int;
BEGIN
  FOR v_ies IN SELECT * FROM demo_campuses ORDER BY schema_name
  LOOP
    v_tag := v_ies.tag;
    PERFORM set_config('search_path', quote_ident(v_ies.schema_name) || ', public', true);

    -- The trigger fills public.beneficiary_index.
    INSERT INTO beneficiaries (id, full_name, document_number, email, phone, origin_school,
      program_id, current_semester, admission_date, cohort_year, status, status_cause, sex, updated_at)
    SELECT 'sim-ben-' || v_tag || '-' || n,
           (ARRAY['Isabella','Samuel','Mariana','Andrés','Luciana','Nicolás','Sofía','José David',
                  'Daniela','Sebastián','Gabriela','Juan Pablo','Valeria','Mateo','Salomé','Emilio','Sara'])[1+k%17]
           || ' ' || (ARRAY['Vega','Martínez','Pérez','Gómez','De la Hoz','Mendoza','Díaz','García',
                              'Orozco','Jiménez','Arrieta','Torres','Rojas'])[1+k%13]
           || ' ' || (ARRAY['López','Navarro','Acosta','Mejía','Pacheco','Suárez','Ortiz','Reyes','Padilla','Lara','Guerra'])[1+k%11],
           (1094000000 + k)::text, 'beca.' || v_tag || '.' || n || '@example.com',
           (3000000000 + k)::text,
           (ARRAY['IED La Normal','IED Las Flores','IED El Prado','IED San Gabriel','IED Nueva Esperanza'])[1+k%5],
           p.id, 3 + 2*(k%3),
           make_date(2025-k%3,7,15), 2025-k%3,
           (CASE WHEN n > v_ies.active THEN (ARRAY['SUSPENDED','SUSPENDED','WITHDRAWN','WITHDRAWN'])[1+n%4]
                 ELSE 'ACTIVE' END)::"BeneficiaryStatus",
           (CASE WHEN n > v_ies.active THEN (ARRAY['DEFERRAL','SUSPENSION','BENEFIT_LOSS','WITHDRAWAL'])[1+n%4]
                 END)::"BeneficiaryStatusCause",
           (ARRAY['FEMALE','MALE'])[1+k%2]::"BeneficiarySex", now()
    FROM generate_series(1, v_ies.students) AS n
    CROSS JOIN LATERAL (SELECT v_ies.base+n AS k) student
    JOIN public.programs p ON p.ies_id = v_ies.id AND p.id = v_ies.id || '-' ||
       CASE WHEN n > v_ies.active THEN 4+n%2 ELSE 1+(n/5+n)%3 END
    ON CONFLICT DO NOTHING;

    -- Everything below needs the staff users of prisma/seed.ts.
    v_operator := (SELECT id FROM public."user"
                   WHERE role = 'IES_OPERATOR' AND "iesId" = v_ies.id ORDER BY email LIMIT 1);
    CONTINUE WHEN v_admin IS NULL OR v_supervisor IS NULL OR v_operator IS NULL;

    -- Two past periods and the open one. The open period keeps the short id.
    -- Every record starts OPEN: a closed one takes no grades.
    TRUNCATE seed_new_records;
    WITH inserted AS (
      INSERT INTO tracking_records (id, beneficiary_id, period_id, program_id, semester, version_id,
        estimated_grade, final_grade, normalized_grade, academic_status, attendance_pct,
        failed_subjects, observations, updated_at)
      SELECT 'sim-track-' || v_tag || '-' || g.n || s.suffix, g.id, s.period_id, g.program_id,
             g.current_semester + s.semester - 3, a.version_id, g.grade,
             CASE WHEN NOT g.pending OR s.past THEN g.grade END,
             CASE WHEN NOT g.pending OR s.past THEN g.grade * 20 END,
             r.status::"AcademicStatus",
             CASE WHEN NOT s.past AND g.profile = 'FAILED' THEN 62 + g.n % 14 ELSE 92 + g.n % 9 END,
             CASE WHEN r.status = 'FAILED' THEN 1 ELSE 0 END,
             CASE WHEN r.status <> 'PASSED' THEN 'follow-up needed' END,
             now()
      FROM (VALUES ('sim-period-2025-2', '-p1', 1, true),
                   ('sim-period-2026-1', '-p2', 2, true),
                   ('sim-period-2026-2', '', 3, false))
             AS s (period_id, suffix, semester, past)
      CROSS JOIN (
        SELECT b.id, b.program_id, b.current_semester, d.n, d.active, d.profile, d.score, d.pending
        FROM beneficiaries b JOIN demo_students d ON d.id = b.id
      ) student
      CROSS JOIN LATERAL (
        SELECT student.*,
          CASE WHEN s.past
            THEN least(5.0, greatest(3.0, round(student.score / 20.0, 2) + ((student.n + s.semester) % 5 - 2) / 10.0))
            ELSE round(student.score / 20.0, 2)
          END AS grade
      ) g
      CROSS JOIN LATERAL (
        SELECT CASE WHEN s.past THEN 'PASSED' WHEN g.profile = 'FAILED' THEN 'FAILED'
                 WHEN g.profile = 'AT_RISK' THEN 'AT_RISK' ELSE 'PASSED' END AS status
      ) r
      JOIN public.ies_grading_models a ON a.id = 'sim-assignment-' || v_ies.schema_name
      WHERE (s.past OR g.active) AND NOT EXISTS (
          SELECT 1 FROM tracking_records t WHERE t.beneficiary_id = g.id AND t.period_id = s.period_id)
        AND NOT EXISTS (
          SELECT 1 FROM public.academic_periods p WHERE p.id = s.period_id AND p.status = 'CLOSED')
        AND NOT EXISTS (
          SELECT 1 FROM public.period_ies_configs c
          WHERE c.period_id = s.period_id AND c.ies_id = v_ies.id AND c.closed)
      ON CONFLICT DO NOTHING
      RETURNING id
    )
    INSERT INTO seed_new_records SELECT id FROM inserted;

    -- One cutoff at a time, in order: none can be submitted before the previous one.
    FOR v_position IN 1..4 LOOP
      INSERT INTO cutoff_grades (id, tracking_record_id, component_id, grade, graded_on, status,
        submitted_at, updated_at)
      SELECT t.id || '-c' || c.position, t.id, c.id, t.estimated_grade,
             (p.start_date + c.position * interval '32 days')::date, 'SUBMITTED',
             p.start_date + c.position * interval '33 days', now()
      FROM seed_new_records n
      JOIN tracking_records t ON t.id = n.id
      JOIN demo_students d ON d.id = t.beneficiary_id
      JOIN public.academic_periods p ON p.id = t.period_id
      JOIN public.grading_model_components c
        ON c.version_id = t.version_id AND c.position = v_position
      -- A pending sheet of the open period still misses its last cutoff.
      WHERE t.period_id <> 'sim-period-2026-2' OR NOT d.pending
        OR c.position < (SELECT max(position) FROM public.grading_model_components m
                         WHERE m.version_id = t.version_id);
    END LOOP;

    INSERT INTO subject_records (id, tracking_record_id, name, credits, grade, status, updated_at)
    SELECT t.id || '-subject-' || s.n, t.id, (ARRAY['Academic writing','Quantitative reasoning'])[s.n], 3, t.final_grade,
           (CASE WHEN t.academic_status = 'FAILED' AND s.n = 1 THEN 'FAILED'
                 WHEN t.academic_status = 'AT_RISK' OR t.final_grade IS NULL THEN 'IN_PROGRESS'
                 ELSE 'PASSED' END)::"SubjectStatus", now()
    FROM seed_new_records r
    JOIN tracking_records t ON t.id = r.id
    CROSS JOIN generate_series(1, 2) AS s (n)
    ON CONFLICT DO NOTHING;

    INSERT INTO english_records (id, tracking_record_id, applies, passed, language_level, updated_at)
    SELECT id || '-english', id, true, true, 'B1', now()
    FROM tracking_records WHERE id IN (SELECT id FROM seed_new_records)
    ON CONFLICT DO NOTHING;

    -- Life project and wellbeing indicators. Some failed students are also low
    -- on them, so those dimensions have high-risk cases.
    INSERT INTO wellbeing_indicators (id, tracking_record_id, dimension, indicator, value, scale, updated_at)
    SELECT t.id || '-' || i.suffix, t.id, i.dimension::"WellbeingDimension", i.indicator,
           CASE WHEN t.period_id = 'sim-period-2026-2' AND d.profile = 'FAILED' AND d.slot < i.low
             THEN 'LOW' ELSE 'HIGH' END, 'LEVEL', now()
    FROM seed_new_records r
    JOIN tracking_records t ON t.id = r.id
    JOIN demo_students d ON d.id = t.beneficiary_id
    CROSS JOIN (VALUES ('wellbeing', 'LIFE_PROJECT', 'GOALS_MOTIVATION', 4),
                       ('health', 'WELLBEING', 'PHYSICAL_HEALTH', 6)) AS i (suffix, dimension, indicator, low)
    ON CONFLICT DO NOTHING;

    -- A pending sheet stays open; the rest are closed.
    UPDATE tracking_records t
    SET status = 'CLOSED',
        closed_at = CASE WHEN t.period_id = 'sim-period-2026-2' THEN '2026-12-10T15:00Z' ELSE p.grade_deadline END,
        updated_at = now()
    FROM public.academic_periods p, demo_students d
    WHERE p.id = t.period_id AND d.id = t.beneficiary_id
      AND (t.period_id <> 'sim-period-2026-2' OR NOT d.pending)
      AND t.id IN (SELECT id FROM seed_new_records);
    v_seeded := v_seeded OR EXISTS (SELECT 1 FROM seed_new_records);

    -- Past periods keep the old JSON format, as history.
    INSERT INTO self_reports (id, beneficiary_id, period_id, window_name, form_id, answers, trend)
    SELECT t.id || '-report', t.beneficiary_id, t.period_id, w.name, f.id,
           jsonb_build_object('mood', 'On track with coursework'), 'POSITIVE'
    FROM tracking_records t
    JOIN public.self_report_forms f ON f.id = 'sim-form-1'
    JOIN public.academic_periods ap ON ap.id = t.period_id
    CROSS JOIN LATERAL (SELECT ap.self_report_windows -> 0 ->> 'name' AS name) w
    WHERE t.id LIKE 'sim-track-%' AND t.period_id <> 'sim-period-2026-2'
    ON CONFLICT DO NOTHING;

    -- Open period: one row per answer on the DEMO version sim-form-2. SYNTHETIC
    -- answers: of each question, the option scored closest to the trend of the
    -- profile; Q18 is answered only when Q17 is YES. A few active students miss
    -- the December window.
    WITH wanted AS (
      SELECT b.id AS beneficiary_id, w.name, w.start_date,
        CASE WHEN w.name <> 'December' THEN 'POSITIVE'
          ELSE CASE d.profile WHEN 'MINIMAL' THEN 'VERY_POSITIVE' WHEN 'NEUTRAL' THEN 'NEUTRAL'
                 WHEN 'ON_ALERT' THEN 'ON_ALERT' ELSE 'POSITIVE' END
        END AS trend
      FROM beneficiaries b
      JOIN demo_students d ON d.id = b.id
      CROSS JOIN public.academic_periods ap
      CROSS JOIN LATERAL (
        SELECT e ->> 'name' AS name, (e ->> 'startDate')::timestamptz AS start_date
        FROM jsonb_array_elements(ap.self_report_windows) e
      ) w
      WHERE ap.id = 'sim-period-2026-2'
        AND ((d.active AND NOT (w.name = 'December' AND d.missing_report))
          OR (NOT d.active AND d.profile = 'MINIMAL' AND w.name = 'December'))
    ), new_reports AS (
      INSERT INTO self_reports (id, beneficiary_id, period_id, window_name, form_id, submitted_at, trend)
      SELECT x.beneficiary_id || '-report-' || lower(x.name), x.beneficiary_id, 'sim-period-2026-2',
             x.name, f.id, x.start_date + interval '2 days', x.trend::"SelfReportTrend"
      FROM wanted x JOIN public.self_report_forms f ON f.id = 'sim-form-2'
      ON CONFLICT DO NOTHING
      RETURNING id, trend
    ), form_options AS (
      SELECT q ->> 'questionId' AS question_id, o ->> 'id' AS option_id,
             (o ->> 'score')::numeric AS score, (o ->> 'displayOrder')::int AS display_order
      FROM public.self_report_forms f
      CROSS JOIN LATERAL jsonb_array_elements(f.questions) q
      CROSS JOIN LATERAL jsonb_array_elements(q -> 'options') o
      WHERE f.id = 'sim-form-2'
    ), chosen AS (
      SELECT DISTINCT ON (r.id, fo.question_id)
             r.id AS report_id, fo.question_id, fo.option_id
      FROM new_reports r
      CROSS JOIN form_options fo
      ORDER BY r.id, fo.question_id,
        abs(fo.score - CASE r.trend WHEN 'VERY_POSITIVE' THEN 4 WHEN 'POSITIVE' THEN 3
                                    WHEN 'NEUTRAL' THEN 2 ELSE 0 END), fo.display_order
    )
    INSERT INTO self_report_answers (id, self_report_id, question_id, option_id, answer_text)
    SELECT report_id || '-' || question_id, report_id, question_id, option_id, NULL
    FROM chosen
    UNION ALL
    SELECT c.report_id || '-srq-18', c.report_id, 'srq-18', NULL, 'Simulated answer: tutoring support'
    FROM chosen c
    WHERE c.question_id = 'srq-17' AND c.option_id = 'srq-17-yes'
    ON CONFLICT DO NOTHING;

    -- Level of the period before: the reference of the trend. The risk of the
    -- open period comes from the engine.
    INSERT INTO risk_assessments (id, beneficiary_id, period_id, dimension, level, score, applied_rules,
      calculated_at)
    SELECT b.id || '-risk-' || lower(x.dimension), b.id, 'sim-period-2026-1', x.dimension::"RiskDimension",
           (ARRAY['MINIMAL','LOW','MODERATE','HIGH'])[1 + d.previous_level]::"RiskLevel",
           round(d.previous_level * 100 / 3.0, 2), '{}', '2026-06-20T15:00Z'
    FROM beneficiaries b
    JOIN demo_students d ON d.id = b.id
    CROSS JOIN (VALUES ('ACADEMIC'), ('OVERALL')) AS x (dimension)
    ON CONFLICT DO NOTHING;

    -- Alerts of that period, already attended.
    INSERT INTO alerts (id, beneficiary_id, risk_assessment_id, alert_type, reason, status, period_id,
      closed_at, closing_reason, notified_at, created_at, updated_at)
    SELECT r.beneficiary_id || '-alert-p2', r.beneficiary_id, r.id, 'RISK_ESCALATION',
           'Risk level is ' || r.level || '.', 'CLOSED', r.period_id, '2026-06-22T15:00Z',
           'Academic support completed.', '2026-05-12T15:00Z', '2026-05-12T15:00Z', now()
    FROM risk_assessments r
    WHERE r.id LIKE 'sim-ben-%' AND r.dimension = 'OVERALL' AND r.level IN ('MODERATE', 'HIGH')
    ON CONFLICT DO NOTHING;

    INSERT INTO alert_history (id, alert_id, risk_assessment_id, level, reason, created_at)
    SELECT md5(a.id)::uuid, a.id, a.risk_assessment_id, r.level::text, a.closing_reason, a.closed_at
    FROM alerts a JOIN risk_assessments r ON r.id = a.risk_assessment_id
    WHERE a.id LIKE 'sim-ben-%'
    ON CONFLICT DO NOTHING;

    INSERT INTO alert_actions (id, alert_id, description, assignee_id, due_date, status, created_by_id,
      completed_at, created_at, updated_at)
    SELECT id || '-action', id, 'Schedule an academic support meeting', v_operator, '2026-06-05',
           'CLOSED', v_operator, '2026-06-03T15:00Z', created_at, now()
    FROM alerts WHERE id LIKE 'sim-ben-%'
    ON CONFLICT DO NOTHING;

    INSERT INTO public."user" (id, name, email, "emailVerified", role, "iesId", "studentId", status)
    SELECT 'sim-user-' || id, full_name, email, true, 'STUDENT', v_ies.id, id,
           CASE WHEN status = 'ACTIVE' THEN 'ACTIVE' ELSE 'INACTIVE' END
    FROM beneficiaries WHERE id LIKE 'sim-ben-%'
    ON CONFLICT DO NOTHING;

    INSERT INTO beneficiary_status_history (id, beneficiary_id, new_status, reason, effective_date,
      changed_by_id)
    SELECT id || '-status-1', id, 'ACTIVE', 'admission', admission_date, v_operator
    FROM beneficiaries WHERE id LIKE 'sim-ben-%'
    ON CONFLICT DO NOTHING;

    INSERT INTO beneficiary_status_history (id, beneficiary_id, previous_status, new_status, cause, reason,
      effective_date, changed_by_id)
    SELECT id || '-status-2', id, 'ACTIVE', status, status_cause, 'Scholarship committee decision', '2026-08-01', v_operator
    FROM beneficiaries WHERE id LIKE 'sim-ben-%' AND status <> 'ACTIVE'
    ON CONFLICT DO NOTHING;

    INSERT INTO promotions (id, beneficiary_id, period_id, tracking_record_id, previous_semester,
      new_semester, result, evaluated_rules, registered_by_id, approved_by_id)
    SELECT id || '-promotion', beneficiary_id, period_id, id, semester, semester + 1,
           (CASE WHEN final_grade >= 3 THEN 'PROMOTED' ELSE 'EXCEPTION_APPROVED' END)::"PromotionResult",
           '[]', v_operator, CASE WHEN final_grade < 3 THEN v_admin END
    FROM tracking_records WHERE id LIKE 'sim-track-%' AND status = 'CLOSED'
    ON CONFLICT DO NOTHING;

    INSERT INTO interviews (id, beneficiary_id, period_id, interviewee_role, purpose, content,
      interview_date, registered_by_id, updated_at)
    SELECT d.id || '-interview', d.id, 'sim-period-2026-2', 'TEACHER', 'follow-up',
           'Agreed on weekly tutoring and an attendance review.', '2026-09-10', v_operator, now()
    FROM demo_students d
    JOIN beneficiaries b ON b.id = d.id
    WHERE (d.active AND (d.profile = 'FAILED' OR (d.profile = 'LOW' AND d.n % 3 = 0)))
       OR (NOT d.active AND d.profile = 'LOW')
    ON CONFLICT DO NOTHING;

    -- Condonation plans of the open period: rejected ones among failed students,
    -- the ones in review among low-risk students, the rest running or approved.
    INSERT INTO condonation_plans (id, beneficiary_id, period_id, modality, year, description,
      duration_value, duration_unit, intensity_hours, start_date, end_date, status, rejection_count, review_notes,
      created_by_id, approved_by_id, approved_at, updated_at)
    WITH special AS (
      SELECT d.id, CASE WHEN d.profile = 'FAILED' THEN 'REJECTED' ELSE 'IN_REVIEW' END AS status
      FROM demo_students d
      WHERE d.tag = v_tag AND d.active AND (
        (d.profile = 'FAILED' AND d.slot < v_ies.rejected)
        OR (d.profile = 'LOW' AND d.slot < v_ies.in_review + v_ies.failed + v_ies.on_alert
              + v_ies.at_risk + v_ies.neutral + v_ies.minimal))
    ), rest AS (
      SELECT d.id,
        CASE WHEN row_number() OVER (ORDER BY (d.n * 7) % v_ies.active, d.n) <= v_ies.in_progress
          THEN 'IN_PROGRESS' ELSE 'APPROVED' END AS status,
        row_number() OVER (ORDER BY (d.n * 7) % v_ies.active, d.n) AS position
      FROM demo_students d
      WHERE d.tag = v_tag AND d.active AND d.id NOT IN (SELECT id FROM special)
    ), planned AS (
      SELECT id, status FROM special
      UNION ALL
      SELECT id, status FROM rest WHERE position <= v_ies.in_progress + v_ies.approved
    )
    SELECT p.id || '-plan', p.id, 'sim-period-2026-2', 'Servicio comunitario', 2026,
           'Acompañamiento en lectura y matemáticas a estudiantes de secundaria', 40, 'HOURS', 40,
           '2026-08-01', '2026-12-20', p.status::"CondonationPlanStatus",
           CASE WHEN p.status = 'REJECTED' THEN 2 ELSE 0 END,
           CASE WHEN p.status = 'REJECTED' THEN 'Las actividades no corresponden a la modalidad.' END,
           v_operator,
           CASE WHEN p.status IN ('IN_PROGRESS', 'APPROVED') THEN v_supervisor END,
           CASE WHEN p.status IN ('IN_PROGRESS', 'APPROVED') THEN '2026-07-30T15:00Z'::timestamptz END,
           now()
    FROM planned p
    ON CONFLICT DO NOTHING;

    INSERT INTO condonation_plan_versions (id, plan_id, version, content, status, submitted_by_id)
    SELECT id || '-v1', id, 1, jsonb_build_object('observations', description),
           (CASE WHEN status::text IN ('IN_PROGRESS', 'APPROVED') THEN 'APPROVED' ELSE status::text END)::"CondonationPlanStatus",
           v_operator
    FROM condonation_plans WHERE id LIKE 'sim-ben-%'
    ON CONFLICT DO NOTHING;

    INSERT INTO plan_activities (id, plan_id, catalog_item_id, description, committed_hours, updated_at)
    SELECT c.id || '-activity-' || a.n, c.id,
           (ARRAY['activity-workshops','activity-fairs'])[a.n], 'Community workshop', 20, now()
    FROM condonation_plans c CROSS JOIN generate_series(1, 2) AS a (n)
    WHERE c.id LIKE 'sim-ben-%'
    ON CONFLICT DO NOTHING;

    INSERT INTO activity_executions (id, plan_activity_id, executed_on, hours, description, updated_at)
    SELECT a.id || '-execution', a.id, '2026-09-20', 5, 'Facilitated a small group workshop', now()
    FROM plan_activities a JOIN condonation_plans c ON c.id = a.plan_id
    WHERE a.id LIKE 'sim-ben-%' AND c.status = 'IN_PROGRESS'
    ON CONFLICT DO NOTHING;

    -- Metadata only: the files do not exist in storage. Same layout as uploads:
    -- IES tax id, student document, file.
    INSERT INTO evidences (id, beneficiary_id, period_id, plan_id, activity_execution_id,
      evidence_type, file_path, file_format, size_bytes, file_hash, uploaded_by_id)
    SELECT e.id || '-evidence', c.beneficiary_id, c.period_id, c.id, e.id, 'ACTIVITY_REPORT',
           v_ies.tax_id || '/' || b.document_number || '/' || e.id || '.pdf', 'PDF', 1024,
           repeat('0', 64), v_operator
    FROM activity_executions e
    JOIN plan_activities a ON a.id = e.plan_activity_id
    JOIN condonation_plans c ON c.id = a.plan_id
    JOIN beneficiaries b ON b.id = c.beneficiary_id
    WHERE e.id LIKE 'sim-ben-%'
    ON CONFLICT DO NOTHING;
  END LOOP;

  -- The past periods close once their records are in.
  IF v_seeded THEN
    UPDATE public.academic_periods SET status = 'CLOSED', updated_at = now()
    WHERE id IN ('sim-period-2025-2', 'sim-period-2026-1') AND status = 'SCHEDULED';

    INSERT INTO public.period_ies_configs (id, period_id, ies_id, closed, closed_at, closing_reason,
      updated_at)
    SELECT 'sim-closed-' || p.code || '-' || i.schema_name, p.id, i.id, true, p.grade_deadline,
           'closing', now()
    FROM public.academic_periods p CROSS JOIN demo_campuses i
    WHERE p.id IN ('sim-period-2025-2', 'sim-period-2026-1')
    ON CONFLICT DO NOTHING;
  END IF;

  -- Closing a period queues its final risk calculation; its levels are the ones
  -- written above.
  DELETE FROM public.risk_jobs WHERE period_id IN ('sim-period-2025-2', 'sim-period-2026-1');

  INSERT INTO public.account (id, "accountId", "providerId", "userId", password, "updatedAt")
  SELECT 'sim-account-' || u.id, u.id, 'credential', u.id, a.password, now()
  FROM public."user" u
  JOIN public.account a ON a."userId" = v_admin AND a."providerId" = 'credential'
  JOIN demo_campuses d ON d.id = u."iesId"
  WHERE u.id LIKE 'sim-%'
  ON CONFLICT DO NOTHING;
END;
$$;
COMMIT;
