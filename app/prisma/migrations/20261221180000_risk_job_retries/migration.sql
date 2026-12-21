-- A job that keeps failing is parked instead of being retried forever.
ALTER TABLE public.risk_jobs
  ADD COLUMN attempts int NOT NULL DEFAULT 0,
  ADD COLUMN last_error text,
  ADD COLUMN failed_at timestamptz(3);
CREATE INDEX risk_jobs_pending_idx ON public.risk_jobs(available_at) WHERE failed_at IS NULL;

-- Queuing a job again gives it a clean set of attempts.
CREATE OR REPLACE FUNCTION public.bdv_queue_period_risk() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  closing_period text;
  closing_ies text;
BEGIN
  IF to_regclass('public.v_tracking_records') IS NULL THEN RETURN NULL; END IF;
  IF TG_TABLE_NAME = 'academic_periods' THEN
    closing_period := NEW.id;
  ELSE
    IF TG_OP='UPDATE' AND OLD.closed THEN RETURN NULL; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.academic_periods WHERE id=NEW.period_id AND status='OPEN')
      THEN RETURN NULL;
    END IF;
    closing_period := NEW.period_id;
    closing_ies := NEW.ies_id;
  END IF;
  INSERT INTO public.risk_jobs (ies_id, beneficiary_id, period_id, is_final)
  SELECT s.ies_id, s.beneficiary_id, s.period_id, true
  FROM (
    SELECT ies_id, beneficiary_id, period_id FROM public.v_tracking_records
    UNION SELECT ies_id, beneficiary_id, period_id FROM public.v_self_reports
    UNION SELECT ies_id, beneficiary_id, period_id FROM public.v_interviews
    UNION SELECT ies_id, beneficiary_id, period_id FROM public.v_condonation_plans
  ) s
  LEFT JOIN public.period_ies_configs cfg ON cfg.period_id=s.period_id AND cfg.ies_id=s.ies_id
  WHERE s.period_id=closing_period AND (s.ies_id=closing_ies OR
    (closing_ies IS NULL AND NOT COALESCE(cfg.closed, false)))
  ORDER BY s.ies_id, s.beneficiary_id
  ON CONFLICT (ies_id, beneficiary_id, period_id)
    DO UPDATE SET revision=gen_random_uuid(), available_at=now(), is_final=true,
      attempts=0, failed_at=NULL, last_error=NULL;
  RETURN NULL;
END;
$$;

-- The simulated rules now read the grade on the 0-100 scale. Databases without
-- them (production) get no simulated data.
UPDATE public.risk_rules
  SET indicator = 'normalized_grade',
      value = CASE id WHEN 'sim-risk-rule-1' THEN 60 ELSE 66 END,
      updated_at = now()
  WHERE id IN ('sim-risk-rule-1', 'sim-risk-rule-2') AND indicator = 'estimated_grade';
INSERT INTO public.risk_rules (id, dimension, indicator, operator, value, level, updated_at)
SELECT 'sim-risk-rule-3', 'ACADEMIC', 'normalized_grade', '<', 90, 'LOW', now()
WHERE (SELECT count(*) FROM public.risk_rules
  WHERE id IN ('sim-risk-rule-1', 'sim-risk-rule-2')) = 2
ON CONFLICT DO NOTHING;
