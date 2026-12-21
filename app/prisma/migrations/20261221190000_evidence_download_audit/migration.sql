-- Evidence downloads are recorded in the audit log: who read which file.
ALTER TYPE "AuditAction" ADD VALUE 'EVIDENCE_DOWNLOAD';
