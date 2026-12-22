-- BDV-020: an export that fails for a transient reason is tried again later.
-- attempts counts the times a worker took it; available_at is when a
-- pending export may be taken again.
ALTER TABLE public.report_exports
 ADD COLUMN attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
 ADD COLUMN available_at timestamptz NOT NULL DEFAULT now();
DROP INDEX public.report_exports_pending;
CREATE INDEX report_exports_pending ON public.report_exports(status, available_at);
