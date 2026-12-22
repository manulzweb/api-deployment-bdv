CREATE TABLE public.report_exports (
 id text PRIMARY KEY, owner_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
 owner_role text NOT NULL, filters jsonb NOT NULL, status text NOT NULL DEFAULT 'PENDING'
 CHECK(status IN ('PENDING','RUNNING','READY','FAILED','EXPIRED')),
 created_at timestamptz NOT NULL DEFAULT now(), started_at timestamptz,
 finished_at timestamptz, row_count integer, file_data bytea, lease_id text
);
CREATE INDEX report_exports_owner ON public.report_exports(owner_id,created_at DESC);
CREATE INDEX report_exports_pending ON public.report_exports(status, created_at);
CREATE UNIQUE INDEX report_exports_active ON public.report_exports(owner_id) WHERE status IN ('PENDING','RUNNING');
