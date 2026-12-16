import type { Prisma } from '../../generated/prisma/client.js';
import type { AuditAction } from '../../generated/prisma/enums.js';
import type { Transaction } from './transaction-runner.js';

/** One row of the audit log, as the audit interceptor builds it. */
export interface AuditRecordInput {
  userId: string;
  userRole: string;
  iesId?: string | null;
  action: AuditAction;
  entity: string;
  entityId: string;
  studentId?: string | null;
  oldValue?: Prisma.InputJsonValue;
  newValue?: Prisma.InputJsonValue;
  reason?: string | null;
  sourceIp?: string | null;
}

/**
 * Writes to the audit log. The audit module binds it to AuditService, so the
 * global AuditInterceptor does not depend on any feature module.
 */
export abstract class AuditLogWriter {
  /**
   * Writes one row. With `tx` it joins that transaction, so the row is undone
   * together with the change it describes.
   */
  abstract record(input: AuditRecordInput, tx?: Transaction): Promise<unknown>;
}
