import type { Page } from '../../../common/dto/page.js';
import type { AuditLog } from '../../../generated/prisma/client.js';
import type {
  AuditLogPageResponseDto,
  AuditLogResponseDto,
} from '../dto/audit-log-response.dto.js';

/** Maps audit log rows to response DTOs. */
export const AuditLogMapper = {
  toResponse(log: AuditLog): AuditLogResponseDto {
    return {
      id: log.id,
      userId: log.userId,
      userRole: log.userRole,
      iesId: log.iesId,
      action: log.action,
      entity: log.entity,
      entityId: log.entityId,
      studentId: log.studentId,
      oldValue: log.oldValue,
      newValue: log.newValue,
      reason: log.reason,
      sourceIp: log.sourceIp,
      createdAt: log.createdAt.toISOString(),
    };
  },

  toPageResponse(page: Page<AuditLog>): AuditLogPageResponseDto {
    return {
      data: page.data.map((log) => AuditLogMapper.toResponse(log)),
      meta: page.meta,
    };
  },
};
