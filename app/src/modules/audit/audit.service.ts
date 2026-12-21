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
import type { AuditLog, Prisma } from '../../generated/prisma/client.js';
import { AuditLogDao } from './dao/audit-log.dao.js';
import type { AuditLogQueryDto } from './dto/audit-log-query.dto.js';

export type AuditLogPage = Page<AuditLog>;

/**
 * Append-only audit log: it only inserts and reads. The database rejects
 * updates and deletes as well.
 */
@Injectable()
export class AuditService implements AuditLogWriter {
  constructor(private readonly logs: AuditLogDao) {}

  /**
   * Single write point. Callers are trusted code, so it checks no permission.
   * With `tx` the row is written inside the caller's transaction.
   */
  record(input: AuditRecordInput, tx?: Transaction): Promise<AuditLog> {
    return this.logs.insert(input, tx);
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

  private async paginate(
    where: Prisma.AuditLogWhereInput,
    { page, limit }: PaginationQueryDto,
  ): Promise<AuditLogPage> {
    const { data, total } = await this.logs.findPage(where, {
      skip: (page - 1) * limit,
      take: limit,
    });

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
