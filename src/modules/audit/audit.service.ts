import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/index.js';
import type { Page } from '../../common/dto/page.js';
import { toPage } from '../../common/utils/to-page.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import {
  AuditLogWriter,
  type AuditRecordInput,
} from '../../common/ports/audit-log-writer.js';
import type { Transaction } from '../../common/ports/transaction-runner.js';
import { toAuditJson } from '../../common/utils/sanitize-audit-value.js';
import type { AuditLog, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../database/prisma.service.js';
import { transactionClient } from '../../database/transaction-client.js';
import type { AuditLogQueryDto } from './dto/audit-log-query.dto.js';

export type AuditLogPage = Page<AuditLog>;

/**
 * Append-only audit log: it only inserts and reads. The database rejects
 * updates and deletes as well.
 */
@Injectable()
export class AuditService implements AuditLogWriter {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Single write point. Callers are trusted code, so it checks no permission.
   * With `tx` the row is written inside the caller's transaction.
   */
  async record(
    { oldValue, newValue, ...input }: AuditRecordInput,
    tx?: Transaction,
  ): Promise<void> {
    await transactionClient(this.prisma, tx).auditLog.create({
      data: {
        ...input,
        oldValue: toAuditJson(oldValue),
        newValue: toAuditJson(newValue),
      },
    });
  }

  findAuditLogs(
    { page, limit, dateFrom, dateTo, iesId, ...filters }: AuditLogQueryDto,
    user: AuthUser,
  ): Promise<AuditLogPage> {
    return this.paginate(
      {
        ...filters,
        iesId: restrictToScope(user, iesId),
        createdAt: { gte: dateFrom, lte: dateTo },
      },
      { page, limit },
    );
  }

  /** Chronological history of a student, within the user's scope. */
  findStudentHistory(
    studentId: string,
    pagination: PaginationQueryDto,
    user: AuthUser,
  ): Promise<AuditLogPage> {
    return this.paginate(
      { studentId, iesId: restrictToScope(user) },
      pagination,
    );
  }

  private async paginate(
    where: Prisma.AuditLogWhereInput,
    { page, limit }: PaginationQueryDto,
  ): Promise<AuditLogPage> {
    const skip = (page - 1) * limit;
    const [data, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return toPage(data, total, { page, limit });
  }
}

/** An IES operator only reads the log of its own IES. */
function restrictToScope(
  { scope }: AuthUser,
  requestedIesId?: string,
): string | undefined {
  if (scope.type !== 'IES') return requestedIesId;
  if (requestedIesId && requestedIesId !== scope.iesId) {
    throw new ForbiddenException(
      'You may not read the audit log of another IES.',
    );
  }
  return scope.iesId;
}
