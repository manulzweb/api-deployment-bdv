import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma, type AuditLog } from '../../generated/prisma/client.js';
import { AuditAction } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { PaginationDto } from './dto/pagination.dto.js';
import type { QueryAuditLogDto } from './dto/query-audit-log.dto.js';
import type { AuditUser } from './types/audit.types.js';

/**
 * HU-23 exposes its own role names (`OPERADOR`, legacy `OPERADOR_IES`), while
 * the audit schema uses `IES_OPERATOR`. Accept all three so IES scoping keeps
 * working regardless of which module produced `request.user`.
 */
function isIesOperator(role: AuditUser['role']): boolean {
  return (
    role === 'IES_OPERATOR' ||
    role === 'OPERADOR_IES' ||
    role === 'OPERADOR'
  );
}

export interface RegisterAuditInput {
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

export interface RegisterExportInput {
  userId: string;
  userRole: string;
  iesId?: string | null;
  entity?: string;
  entityId?: string;
  reportId?: string;
  format: string;
  filters?: Prisma.InputJsonValue;
  totalRecords?: number;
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
 * Cross-cutting audit service.
 *
 * By design it does NOT expose update/delete on AuditLog: the audit log is
 * append-only. Every read uses the base Prisma client so historical records can
 * be queried without the soft-delete filter.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Single write point for AuditLog. It does not validate permissions: it must
   * be called from trusted code (interceptor, Auth, internal jobs).
   */
  async record(input: RegisterAuditInput): Promise<AuditLog> {
    const data: Prisma.AuditLogCreateInput = {
      userId: input.userId,
      userRole: input.userRole,
      iesId: input.iesId ?? null,
      action: input.action,
      entity: input.entity,
      entityId: input.entityId,
      studentId: input.studentId ?? null,
      reason: input.reason ?? null,
      sourceIp: input.sourceIp ?? null,
    };

    if (input.oldValue !== undefined) {
      data.oldValue = input.oldValue;
    }
    if (input.newValue !== undefined) {
      data.newValue = input.newValue;
    }

    return this.prisma.auditLog.create({ data });
  }

  /**
   * Records a report export with its minimum traceability data.
   */
  async recordExport(input: RegisterExportInput): Promise<AuditLog> {
    const entityId =
      input.entityId ?? input.reportId ?? `export-${Date.now()}`;

    return this.record({
      userId: input.userId,
      userRole: input.userRole,
      iesId: input.iesId,
      action: AuditAction.REPORT_EXPORT,
      entity: input.entity ?? 'Report',
      entityId,
      newValue: {
        format: input.format,
        filters: input.filters ?? {},
        totalRecords: input.totalRecords ?? null,
      },
      reason: input.reason,
      sourceIp: input.sourceIp,
    });
  }

  /**
   * Paginated, filterable general report.
   *
   * An IES_OPERATOR can only see records from their own IES; the filter is
   * enforced on the server and cannot be widened through query params.
   */
  async findAuditLogs(
    query: QueryAuditLogDto,
    user: AuditUser,
  ): Promise<AuditLogPage> {
    const where = this.buildWhere(query, user);
    return this.paginate(where, query.page, query.limit);
  }

  /**
   * Chronological history for a student.
   *
   * TODO(auth/domain): the `Student` model does not exist yet in
   * prisma/schema.prisma. When the scholarships team adds it, replace the
   * mitigation with the real ownership check:
   *
   *   const student = await this.prisma.student.findFirst({
   *     where: { id: studentId, iesId: user.iesId, deletedAt: null },
   *     select: { id: true },
   *   });
   *   if (!student) {
   *     throw new ForbiddenException('El estudiante no pertenece a su IES.');
   *   }
   *
   * Meanwhile the audit log is filtered by the operator's IES so it can never
   * read records from another IES through this endpoint.
   */
  async findStudentHistory(
    studentId: string,
    query: PaginationDto,
    user: AuditUser,
  ): Promise<AuditLogPage> {
    if (!studentId) {
      throw new BadRequestException('El studentId es obligatorio.');
    }

    const where: Prisma.AuditLogWhereInput = { studentId };

    if (isIesOperator(user.role)) {
      if (!user.iesId) {
        throw new ForbiddenException(
          'El operador no tiene una IES asignada; no puede consultar estudiantes.',
        );
      }
      where.iesId = user.iesId;
    }

    return this.paginate(where, query.page, query.limit);
  }

  private buildWhere(
    query: QueryAuditLogDto,
    user: AuditUser,
  ): Prisma.AuditLogWhereInput {
    const where: Prisma.AuditLogWhereInput = {};

    if (query.userId) where.userId = query.userId;
    if (query.action) where.action = query.action;
    if (query.entity) where.entity = query.entity;
    if (query.entityId) where.entityId = query.entityId;
    if (query.studentId) where.studentId = query.studentId;

    if (query.dateFrom || query.dateTo) {
      const from = query.dateFrom ? new Date(query.dateFrom) : undefined;
      const to = query.dateTo ? new Date(query.dateTo) : undefined;

      if (from && to && from > to) {
        throw new BadRequestException(
          'dateFrom no puede ser posterior a dateTo.',
        );
      }

      where.createdAt = {};
      if (from) where.createdAt.gte = from;
      if (to) where.createdAt.lte = to;
    }

    if (isIesOperator(user.role)) {
      if (!user.iesId) {
        throw new ForbiddenException(
          'El operador no tiene una IES asignada; no puede consultar la bitácora.',
        );
      }
      if (query.iesId && query.iesId !== user.iesId) {
        throw new ForbiddenException(
          'No está autorizado a consultar la bitácora de otra IES.',
        );
      }
      where.iesId = user.iesId;
    } else if (query.iesId) {
      where.iesId = query.iesId;
    }

    return where;
  }

  private async paginate(
    where: Prisma.AuditLogWhereInput,
    page = 1,
    limit = 20,
  ): Promise<AuditLogPage> {
    const pageNumber = Math.max(1, page);
    const pageSize = Math.min(100, Math.max(1, limit));
    const skip = (pageNumber - 1) * pageSize;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data,
      meta: {
        page: pageNumber,
        limit: pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
        hasNext: skip + data.length < total,
        hasPrev: pageNumber > 1,
      },
    };
  }
}
