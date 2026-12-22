-- Report downloads are recorded in the audit log: who read which export.
ALTER TYPE "AuditAction" ADD VALUE 'REPORT_DOWNLOAD';
