-- Only named demo tenants may receive synthetic records.
BEGIN;
CREATE TEMP TABLE demo_campuses ON COMMIT DROP AS
SELECT i.id, i.schema_name, d.*
FROM (VALUES ('uninorte',57,1000,'Valentina Castro'),
             ('unisimon',49,2000,'Juan Esteban Ruiz'),
             ('unilibre',36,3000,'Laura Herrera'),
             ('cuc',41,4000,'Camilo Vargas')) AS d(tag,students,base,operator_name)
JOIN public.ies i ON i.id = 'bdv-' || tag AND i.schema_name = 'ies_bdv_' || tag;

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
      program_id, current_semester, admission_date, cohort_year, status, updated_at)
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
           (CASE WHEN n % 5 IN (0,4) THEN (ARRAY['DEFERRED','SUSPENDED','BENEFIT_LOST','WITHDRAWN'])[1+(n/5)%4]
                 ELSE 'ACTIVE' END)::"BeneficiaryStatus", now()
    FROM generate_series(1, v_ies.students) AS n
    CROSS JOIN LATERAL (SELECT v_ies.base+n AS k) student
    JOIN public.programs p ON p.ies_id = v_ies.id AND p.id = v_ies.id || '-' ||
       CASE WHEN n%5 IN (0,4) THEN 4+n%2 ELSE 1+(n/5+n)%3 END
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
             CASE WHEN s.past THEN g.grade END, CASE WHEN s.past THEN g.grade * 20 END,
             r.status::"AcademicStatus",
             70 + g.n % 31, CASE WHEN s.past AND g.grade < 3 THEN 2 ELSE 0 END,
             CASE WHEN r.status <> 'PASSED' THEN 'follow-up needed' END,
             now()
      FROM (VALUES ('sim-period-2025-2', '-p1', 1, true),
                   ('sim-period-2026-1', '-p2', 2, true),
                   ('sim-period-2026-2', '', 3, false))
             AS s (period_id, suffix, semester, past)
      CROSS JOIN (
        SELECT id, program_id, current_semester, status, substring(id FROM '\d+$')::int AS n
              FROM beneficiaries WHERE id LIKE 'sim-ben-%'
      ) student
      CROSS JOIN LATERAL (SELECT student.*, 2.5 + ((student.n*7+s.semester*3)%26)/10.0 AS grade) g
      CROSS JOIN LATERAL (
        SELECT CASE WHEN g.grade >= 3.3 OR (s.past AND g.grade >= 3) THEN 'PASSED'
                 WHEN s.past THEN 'FAILED' ELSE 'AT_RISK' END AS status
      ) r
      JOIN public.ies_grading_models a ON a.id = 'sim-assignment-' || v_ies.schema_name
      WHERE (s.past OR g.status = 'ACTIVE') AND NOT EXISTS (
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
      SELECT t.id || '-c' || c.position, t.id, c.id,
             -- Offset the first two grades without changing their weighted mean.
             t.estimated_grade + CASE
               WHEN t.estimated_grade > 4.3 THEN 0
               WHEN v_tag = 'uninorte' THEN (ARRAY[-0.7,0.5,0,0])[c.position]
               ELSE (ARRAY[-0.2,0.2,0,0])[c.position] END,
             (p.start_date + c.position * interval '32 days')::date, 'SUBMITTED',
             p.start_date + c.position * interval '33 days', now()
      FROM seed_new_records n
      JOIN tracking_records t ON t.id = n.id
      JOIN public.academic_periods p ON p.id = t.period_id
      JOIN public.grading_model_components c
        ON c.version_id = t.version_id AND c.position = v_position
      -- The open period still misses its last cutoff.
      WHERE c.position <= 2 OR t.period_id <> 'sim-period-2026-2';
    END LOOP;

    INSERT INTO subject_records (id, tracking_record_id, name, credits, grade, status, updated_at)
    SELECT t.id || '-subject-' || s.n, t.id, (ARRAY['Academic writing','Quantitative reasoning'])[s.n], 3, t.final_grade,
           (CASE WHEN t.final_grade IS NULL THEN 'IN_PROGRESS' WHEN t.final_grade >= 3 THEN 'PASSED'
             ELSE 'FAILED' END)::"SubjectStatus", now()
    FROM seed_new_records r
    JOIN tracking_records t ON t.id = r.id
    CROSS JOIN generate_series(1, 2) AS s (n)
    ON CONFLICT DO NOTHING;

    INSERT INTO english_records (id, tracking_record_id, applies, language_level, updated_at)
    SELECT id || '-english', id, true, 'B1', now()
    FROM tracking_records WHERE id IN (SELECT id FROM seed_new_records)
    ON CONFLICT DO NOTHING;

    -- HU-12 catalog: goals and motivation belong to the life project. Rows an
    -- older seed already wrote keep their values (ON CONFLICT DO NOTHING).
    INSERT INTO wellbeing_indicators (id, tracking_record_id, dimension, indicator, value, scale, updated_at)
    SELECT id || '-wellbeing', id, 'LIFE_PROJECT', 'GOALS_MOTIVATION',
           CASE WHEN academic_status = 'PASSED' THEN 'HIGH' ELSE 'LOW' END, 'LEVEL', now()
    FROM tracking_records WHERE id IN (SELECT id FROM seed_new_records)
    ON CONFLICT DO NOTHING;

    UPDATE tracking_records t
    SET status = 'CLOSED', closed_at = p.grade_deadline, updated_at = now()
    FROM public.academic_periods p
    WHERE p.id = t.period_id AND t.period_id <> 'sim-period-2026-2'
      AND t.id IN (SELECT id FROM seed_new_records);
    v_seeded := true;

    -- Which records get a self-report: every closed one, and in the open period
    -- those below 95% attendance. Closed periods use the old JSON format, kept
    -- as history; the open period uses one row per answer (below).
    INSERT INTO self_reports (id, beneficiary_id, period_id, window_name, form_id, answers, trend)
    SELECT t.id || '-report', t.beneficiary_id, t.period_id, w.name, f.id,
           jsonb_build_object('mood',CASE WHEN t.academic_status = 'PASSED' THEN 'On track with coursework' ELSE 'I need tutoring before finals' END),
           (CASE WHEN t.academic_status = 'PASSED' THEN 'POSITIVE' ELSE 'ON_ALERT' END)::"SelfReportTrend"
    FROM tracking_records t
    JOIN public.self_report_forms f ON f.id = 'sim-form-1'
    JOIN public.academic_periods ap ON ap.id = t.period_id
    CROSS JOIN LATERAL (SELECT ap.self_report_windows -> 0 ->> 'name' AS name) w
    WHERE t.id LIKE 'sim-track-%' AND t.period_id <> 'sim-period-2026-2'
      AND (t.status = 'CLOSED' OR t.attendance_pct < 95)
    ON CONFLICT DO NOTHING;

    -- Self-reports of the open period with one row per answer (HU-14), on the
    -- DEMO version sim-form-2. SYNTHETIC answers: a student who passed picks
    -- the best scored option of each question of that version, the rest the
    -- worst one; the open question Q18 is answered only when Q17 is YES.
    -- Options and scores come from the copy the version keeps, not the bank.
    WITH new_reports AS (
      INSERT INTO self_reports (id, beneficiary_id, period_id, window_name, form_id, submitted_at)
      SELECT t.id || '-report', t.beneficiary_id, t.period_id, w.name, f.id,
             w.start_date + interval '2 days'
      FROM tracking_records t
      JOIN public.self_report_forms f ON f.id = 'sim-form-2'
      JOIN public.academic_periods ap ON ap.id = t.period_id
      CROSS JOIN LATERAL (
        SELECT ap.self_report_windows -> 0 ->> 'name' AS name,
               (ap.self_report_windows -> 0 ->> 'startDate')::timestamptz AS start_date
      ) w
      WHERE t.id LIKE 'sim-track-%' AND t.period_id = 'sim-period-2026-2'
        AND (t.status = 'CLOSED' OR t.attendance_pct < 95)
      ON CONFLICT DO NOTHING
      RETURNING id, beneficiary_id, period_id
    ), passed AS (
      SELECT r.id, coalesce(t.academic_status = 'PASSED', false) AS passed
      FROM new_reports r
      LEFT JOIN tracking_records t
        ON t.beneficiary_id = r.beneficiary_id AND t.period_id = r.period_id
    ), form_options AS (
      SELECT q ->> 'questionId' AS question_id, o ->> 'id' AS option_id,
             (o ->> 'score')::numeric AS score, (o ->> 'displayOrder')::int AS display_order
      FROM public.self_report_forms f
      CROSS JOIN LATERAL jsonb_array_elements(f.questions) q
      CROSS JOIN LATERAL jsonb_array_elements(q -> 'options') o
      WHERE f.id = 'sim-form-2'
    ), chosen AS (
      SELECT DISTINCT ON (p.id, fo.question_id)
             p.id AS report_id, fo.question_id, fo.option_id
      FROM passed p
      CROSS JOIN form_options fo
      ORDER BY p.id, fo.question_id,
               CASE WHEN p.passed THEN -fo.score ELSE fo.score END, fo.display_order
    )
    INSERT INTO self_report_answers (id, self_report_id, question_id, option_id, answer_text)
    SELECT report_id || '-' || question_id, report_id, question_id, option_id, NULL
    FROM chosen
    UNION ALL
    SELECT c.report_id || '-srq-18', c.report_id, 'srq-18', NULL, 'Simulated answer: tutoring support'
    FROM chosen c
    WHERE c.question_id = 'srq-17' AND c.option_id = 'srq-17-yes'
    ON CONFLICT DO NOTHING;

    -- Their trend, as the API calculates it: the average of the scores of the
    -- scored answers, classified by the bands of the version. Scores come from
    -- the copy of the version. Only rows still without a trend are touched,
    -- so a new run never changes a trend already stored.
    UPDATE self_reports r
    SET trend = (
      SELECT (band ->> 'trend')::"SelfReportTrend"
      FROM jsonb_array_elements(f.trend_bands) band
      WHERE (band ->> 'minimum')::numeric <= s.average
      ORDER BY (band ->> 'minimum')::numeric DESC
      LIMIT 1
    )
    FROM (
      SELECT a.self_report_id, avg((o ->> 'score')::numeric) AS average
      FROM self_report_answers a
      JOIN self_reports answered ON answered.id = a.self_report_id
      JOIN public.self_report_forms af ON af.id = answered.form_id
      CROSS JOIN LATERAL jsonb_array_elements(af.questions) q
      CROSS JOIN LATERAL jsonb_array_elements(q -> 'options') o
      WHERE q ->> 'questionId' = a.question_id AND (q ->> 'scored')::boolean
        AND o ->> 'id' = a.option_id
      GROUP BY a.self_report_id
    ) s, public.self_report_forms f
    WHERE r.id = s.self_report_id AND f.id = r.form_id AND r.form_id = 'sim-form-2'
      AND r.trend IS NULL AND r.id LIKE 'sim-track-%';

    INSERT INTO risk_assessments (id, beneficiary_id, period_id, dimension, level, applied_rules)
    SELECT id || '-risk', beneficiary_id, period_id, 'ACADEMIC',
           (CASE WHEN estimated_grade < 3 THEN 'HIGH' WHEN estimated_grade < 3.3 THEN 'MODERATE'
             ELSE 'LOW' END)::"RiskLevel", '[]'
    FROM tracking_records WHERE id LIKE 'sim-track-%'
    ON CONFLICT DO NOTHING;

    INSERT INTO alerts (id, beneficiary_id, risk_assessment_id, alert_type, reason, updated_at)
    SELECT id || '-alert', beneficiary_id, id, 'ACADEMIC_RISK', 'Estimated grade below 3.0', now()
    FROM risk_assessments WHERE id LIKE 'sim-track-%' AND level = 'HIGH'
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

    INSERT INTO beneficiary_status_history (id, beneficiary_id, previous_status, new_status, reason,
      effective_date, changed_by_id)
    SELECT id || '-status-2', id, 'ACTIVE', status, 'Scholarship committee decision', '2026-08-01', v_operator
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
    SELECT id || '-interview', beneficiary_id, period_id, 'TEACHER', 'follow-up',
           'Agreed on weekly tutoring and an attendance review.', '2026-09-10', v_operator, now()
    FROM tracking_records WHERE id LIKE 'sim-track-%' AND status = 'OPEN'
    ON CONFLICT DO NOTHING;

    INSERT INTO condonation_plans (id, beneficiary_id, period_id, modality, year, description,
      duration_value, duration_unit, start_date, end_date, status, created_by_id, approved_by_id,
      approved_at, updated_at)
    SELECT id || '-plan', beneficiary_id, period_id, 'community service', 2026,
           'Support secondary school students with reading and mathematics', 40, 'HOURS', '2026-08-01', '2026-12-20', 'IN_PROGRESS',
           v_operator, v_supervisor, '2026-07-30T15:00Z', now()
    FROM tracking_records WHERE id LIKE 'sim-track-%' AND status = 'OPEN'
    ON CONFLICT DO NOTHING;

    INSERT INTO condonation_plan_versions (id, plan_id, version, content, status, submitted_by_id)
    SELECT id || '-v1', id, 1, jsonb_build_object('observations', description), 'APPROVED', v_operator
    FROM condonation_plans WHERE id LIKE 'sim-track-%'
    ON CONFLICT DO NOTHING;

    INSERT INTO plan_activities (id, plan_id, catalog_item_id, description, committed_hours, updated_at)
    SELECT c.id || '-activity-' || a.n, c.id, 'sim-activity-' || a.n, 'Community workshop', 20, now()
    FROM condonation_plans c CROSS JOIN generate_series(1, 2) AS a (n)
    WHERE c.id LIKE 'sim-track-%'
    ON CONFLICT DO NOTHING;

    INSERT INTO activity_executions (id, plan_activity_id, executed_on, hours, description, updated_at)
    SELECT id || '-execution', id, '2026-09-20', 5, 'Facilitated a small group workshop', now()
    FROM plan_activities WHERE id LIKE 'sim-track-%'
    ON CONFLICT DO NOTHING;

    -- Metadata only: the files do not exist in storage.
    INSERT INTO evidences (id, beneficiary_id, period_id, plan_id, activity_execution_id,
      evidence_type, file_path, file_format, size_bytes, file_hash, uploaded_by_id)
    SELECT e.id || '-evidence', c.beneficiary_id, c.period_id, c.id, e.id, 'ACTIVITY_REPORT',
           'simulated/' || e.id || '.pdf', 'PDF', 1024, repeat('0', 64), v_operator
    FROM activity_executions e
    JOIN plan_activities a ON a.id = e.plan_activity_id
    JOIN condonation_plans c ON c.id = a.plan_id
    WHERE e.id LIKE 'sim-track-%'
    ON CONFLICT DO NOTHING;

    INSERT INTO tasks (id, beneficiary_id, alert_id, task_type, description, assignee_id,
      created_by_id, due_date, updated_at)
    SELECT id || '-task', beneficiary_id, id, 'FOLLOW_UP', 'Schedule an academic support meeting', v_operator,
           v_admin, '2026-12-18', now()
    FROM alerts WHERE id LIKE 'sim-track-%'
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
