import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth/index.js';
import type { AuditLog, Prisma } from '../../generated/prisma/client.js';
import type { AuditAction } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { AuditLogQueryDto } from './dto/audit-log-query.dto.js';
import type { PaginationDto } from './dto/pagination.dto.js';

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

export interface AuditLogPage {
  data: AuditLog[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/**
 * Append-only audit log: it only inserts and reads. The database rejects
 * updates and deletes as well.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Single write point. Callers are trusted code, so it checks no permission. */
  record(input: AuditRecordInput): Promise<AuditLog> {
    return this.prisma.auditLog.create({ data: input });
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
    pagination: PaginationDto,
    user: AuthUser,
  ): Promise<AuditLogPage> {
    return this.paginate(
      { studentId, iesId: restrictToScope(user) },
      pagination,
    );
  }

  private async paginate(
    where: Prisma.AuditLogWhereInput,
    { page, limit }: PaginationDto,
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

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNext: skip + data.length < total,
        hasPrev: page > 1,
      },
    };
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
