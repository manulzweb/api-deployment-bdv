-- Queuing a job again gives it a clean set of attempts. The triggers stay as they are.
CREATE OR REPLACE FUNCTION bdv_enqueue_risk() RETURNS trigger LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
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
    DO UPDATE SET revision=gen_random_uuid(), available_at=now(),
      attempts=0, failed_at=NULL, last_error=NULL;
  RETURN NULL;
END;
$$;
