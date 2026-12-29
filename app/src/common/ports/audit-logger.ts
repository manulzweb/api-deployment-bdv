import type { Transaction } from './transaction-runner.js';

/** Same actions as the `AuditAction` enum of the audit log. */
export type AuditedAction =
  | 'CREATE'
  | 'UPDATE'
  | 'STATUS_CHANGE'
  | 'PROMOTION'
  | 'PERIOD_REOPEN'
  | 'EVIDENCE_UPLOAD'
  | 'EVIDENCE_DOWNLOAD'
  | 'REPORT_EXPORT'
  | 'REPORT_DOWNLOAD';

export interface AuditEntry {
  userId: string | null;
  action: AuditedAction;
  entity: string;
  entityId: string;
  iesId?: string;
  studentId?: string;
  oldValue?: object | null;
  newValue: object;
  reason?: string | null;
  sourceIp?: string | null;
}

/** Records a change in the same transaction that applies it. */
export abstract class AuditLogger {
  abstract record(entry: AuditEntry, tx: Transaction): Promise<void>;
}
