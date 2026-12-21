import { Injectable } from '@nestjs/common';
import type { AuditRecordInput } from '../../../common/ports/audit-log-writer.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import type { AuditLog, Prisma } from '../../../generated/prisma/client.js';
import { AuditLogDao } from './audit-log.dao.js';

@Injectable()
export class PrismaAuditLogDao extends AuditLogDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  insert(input: AuditRecordInput, tx?: Transaction): Promise<AuditLog> {
    return transactionClient(this.prisma, tx).auditLog.create({ data: input });
  }

  async findPage(
    where: Prisma.AuditLogWhereInput,
    { skip, take }: { skip: number; take: number },
  ): Promise<{ data: AuditLog[]; total: number }> {
    const [data, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { data, total };
  }
}
