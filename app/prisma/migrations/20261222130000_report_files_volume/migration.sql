-- Report files move out of the database to a private volume, so student data
-- stays out of PostgreSQL and its backups. The files that were READY are not on
-- the volume: they are marked EXPIRED and the report can be requested again.
UPDATE public.report_exports SET status = 'EXPIRED' WHERE status = 'READY';
ALTER TABLE public.report_exports DROP COLUMN file_data;

-- DELIVERED: the file was downloaded and deleted right after.
ALTER TABLE public.report_exports DROP CONSTRAINT report_exports_status_check;
ALTER TABLE public.report_exports ADD CONSTRAINT report_exports_status_check
  CHECK (status IN ('PENDING','RUNNING','READY','FAILED','EXPIRED','DELIVERED'));
