CREATE TABLE public.risk_policies (
  scope text PRIMARY KEY,
  ies_id text UNIQUE REFERENCES public.ies(id) ON DELETE CASCADE ON UPDATE CASCADE,
  settings jsonb NOT NULL,
  updated_at timestamptz(3) NOT NULL DEFAULT now(),
  CHECK (scope = COALESCE('ies:' || ies_id, 'global'))
);

CREATE TABLE public.risk_jobs (
  ies_id text NOT NULL,
  beneficiary_id text NOT NULL,
  period_id text NOT NULL,
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  is_final boolean NOT NULL DEFAULT false,
  available_at timestamptz(3) NOT NULL DEFAULT now(),
  PRIMARY KEY (ies_id, beneficiary_id, period_id)
);
CREATE INDEX risk_jobs_available_at_idx ON public.risk_jobs(available_at);

-- Capture the last pending observations even if the period closes between polls.
CREATE FUNCTION public.bdv_queue_period_risk() RETURNS trigger LANGUAGE plpgsql AS $$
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
    DO UPDATE SET revision=gen_random_uuid(), available_at=now(), is_final=true;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_final_period_risk AFTER UPDATE OF status ON public.academic_periods
  FOR EACH ROW WHEN (OLD.status='OPEN' AND NEW.status='CLOSED')
  EXECUTE FUNCTION public.bdv_queue_period_risk();
CREATE TRIGGER trg_final_ies_risk AFTER INSERT OR UPDATE OF closed ON public.period_ies_configs
  FOR EACH ROW WHEN (NEW.closed)
  EXECUTE FUNCTION public.bdv_queue_period_risk();
