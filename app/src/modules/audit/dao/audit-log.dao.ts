import type { AuditRecordInput } from '../../../common/ports/audit-log-writer.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { AuditLog, Prisma } from '../../../generated/prisma/client.js';

export abstract class AuditLogDao {
  abstract insert(input: AuditRecordInput, tx?: Transaction): Promise<AuditLog>;
  /** Newest first. */
  abstract findPage(
    where: Prisma.AuditLogWhereInput,
    page: { skip: number; take: number },
  ): Promise<{ data: AuditLog[]; total: number }>;
}
