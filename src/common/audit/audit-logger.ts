import type { Transaction } from '../persistence/transaction-runner.js';

/** Same actions as the `AuditAction` enum of the audit log. */
export type AuditedAction =
  'CREATE' | 'UPDATE' | 'STATUS_CHANGE' | 'PERIOD_REOPEN';

export interface AuditEntry {
  userId: string | null;
  action: AuditedAction;
  entity: string;
  entityId: string;
  iesId?: string;
  oldValue?: object | null;
  newValue: object;
  reason?: string | null;
}

/** Records a change in the same transaction that applies it. */
export abstract class AuditLogger {
  abstract record(entry: AuditEntry, tx: Transaction): Promise<void>;
}
