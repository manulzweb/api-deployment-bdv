import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { toAuditJson } from '../common/utils/sanitize-audit-value.js';
import { AuditLogger, type AuditEntry } from '../common/ports/audit-logger.js';
import type { Transaction } from '../common/ports/transaction-runner.js';
import { PrismaService } from './prisma.service.js';
import { transactionClient } from './transaction-client.js';

/** Writes feature audit entries to the public append-only audit table. */
@Injectable()
export class PrismaAuditLogger extends AuditLogger {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async record(entry: AuditEntry, tx: Transaction): Promise<void> {
    const client = transactionClient(this.prisma, tx);
    await client.$executeRaw`
      INSERT INTO public.audit_logs
        (id, user_id, user_role, ies_id, action, entity, entity_id,
         student_id, old_value, new_value, reason, source_ip)
      VALUES (
        ${randomUUID()},
        ${entry.userId ?? 'system'},
        COALESCE((SELECT role FROM public."user" WHERE id = ${entry.userId}), 'SYSTEM'),
        ${entry.iesId ?? null},
        ${entry.action}::public."AuditAction",
        ${entry.entity},
        ${entry.entityId},
        ${entry.studentId ?? null},
        ${toAuditJson(entry.oldValue) ?? null}::jsonb,
        ${toAuditJson(entry.newValue) ?? null}::jsonb,
        ${entry.reason ?? null},
        ${entry.sourceIp ?? null}
      )
    `;
  }
}
