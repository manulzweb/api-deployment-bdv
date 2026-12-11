import type { AuditAction } from '../../generated/prisma/enums.js';
import type { Transaction } from './transaction-runner.js';

/** Author of changes made by the system, such as reactions to events. */
export const SYSTEM_AUTHOR = { userId: 'system', userRole: 'SYSTEM' } as const;

/** One row of the audit log. */
export interface AuditRecordInput {
  userId: string;
  userRole: string;
  iesId?: string | null;
  action: AuditAction;
  entity: string;
  entityId: string;
  studentId?: string | null;
  /** Stored as sanitized JSON: dates become strings, secrets are redacted. */
  oldValue?: unknown;
  newValue?: unknown;
  reason?: string | null;
  sourceIp?: string | null;
}

/**
 * The only way to write to the audit log. The audit module binds it to
 * AuditService, so neither `common/` nor the feature modules depend on it.
 */
export abstract class AuditLogWriter {
  /**
   * Writes one row. With `tx` it joins that transaction, so the row is undone
   * together with the change it describes.
   */
  abstract record(input: AuditRecordInput, tx?: Transaction): Promise<void>;
}
