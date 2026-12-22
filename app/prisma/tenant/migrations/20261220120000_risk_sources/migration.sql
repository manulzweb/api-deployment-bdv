-- Queue changes in the source transaction, including writes by independent modules.
-- Restrict name resolution to this IES, even on connections shared across schemas.
CREATE FUNCTION bdv_enqueue_risk() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE
  payload jsonb;
  student text;
  period text;
  institution text;
BEGIN
  SELECT id INTO institution FROM public.ies WHERE schema_name = TG_TABLE_SCHEMA;
  IF institution IS NULL THEN RETURN NULL; END IF;
  payload := CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  IF TG_TABLE_NAME IN ('wellbeing_indicators','subject_records','english_records') THEN
    SELECT beneficiary_id, period_id INTO student, period
    FROM tracking_records WHERE id = payload->>'tracking_record_id';
  ELSIF TG_TABLE_NAME = 'activity_executions' THEN
    SELECT p.beneficiary_id, p.period_id INTO student, period
    FROM plan_activities a JOIN condonation_plans p ON p.id = a.plan_id
    WHERE a.id = payload->>'plan_activity_id';
  ELSIF TG_TABLE_NAME = 'plan_activities' THEN
    SELECT beneficiary_id, period_id INTO student, period
    FROM condonation_plans WHERE id = payload->>'plan_id';
  ELSE
    student := payload->>'beneficiary_id';
    period := payload->>'period_id';
  END IF;
  IF student IS NULL OR period IS NULL THEN RETURN NULL; END IF;
  INSERT INTO public.risk_jobs (ies_id, beneficiary_id, period_id)
    VALUES (institution,student,period)
  ON CONFLICT (ies_id,beneficiary_id,period_id)
    DO UPDATE SET revision=gen_random_uuid(), available_at=now();
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  source_name text;
BEGIN
  FOREACH source_name IN ARRAY ARRAY['self_reports','subject_records','wellbeing_indicators',
    'english_records','interviews','condonation_plans','plan_activities','activity_executions','evidences']
  LOOP
    EXECUTE format('CREATE TRIGGER trg_risk_source AFTER INSERT OR UPDATE OR DELETE ON %I
      FOR EACH ROW EXECUTE FUNCTION bdv_enqueue_risk()', source_name);
  END LOOP;
END;
$$;

-- Start new sheets without assuming low risk. Grades and metrics are evaluated synchronously.
CREATE TRIGGER trg_risk_sheet AFTER INSERT ON tracking_records
  FOR EACH ROW EXECUTE FUNCTION bdv_enqueue_risk();

INSERT INTO public.risk_jobs (ies_id, beneficiary_id, period_id)
SELECT i.id, s.beneficiary_id, s.period_id
FROM (
  SELECT beneficiary_id, period_id FROM tracking_records
  UNION SELECT beneficiary_id, period_id FROM self_reports
  UNION SELECT beneficiary_id, period_id FROM interviews
  UNION SELECT beneficiary_id, period_id FROM condonation_plans
) s
JOIN public.ies i ON i.schema_name=current_schema()
JOIN public.academic_periods p ON p.id=s.period_id AND p.status='OPEN'
ON CONFLICT DO NOTHING;
