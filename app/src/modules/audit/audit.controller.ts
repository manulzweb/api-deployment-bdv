import { Permission } from '../../common/enums/index.js';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AuditService } from './audit.service.js';
import type { AuditLogPageResponseDto } from './dto/audit-log-response.dto.js';
import { AuditLogMapper } from './mapper/audit-log.mapper.js';
import type { AuditLogQueryDto } from './dto/audit-log-query.dto.js';
import { auditLogPageSchema } from './schemas/audit-log-page.schema.js';
import { auditLogQuerySchema } from './schemas/audit-log-query.schema.js';

/** Read only: the log is written by AuditInterceptor and trusted code. */
@ApiTags('Audit')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid filters.' })
@Controller('audit-entries')
@RequirePermission(Permission.AUDIT_LOG_VIEW)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @ApiOperation({
    summary: 'Query the audit log',
    description: 'Audit records within the scope of the user.',
  })
  @ApiOkResponse({
    description: 'Page of records.',
    standardSchema: auditLogPageSchema,
  })
  async list(
    @Query({ schema: auditLogQuerySchema }) query: AuditLogQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AuditLogPageResponseDto> {
    return AuditLogMapper.toPageResponse(
      await this.auditService.findAuditLogs(query, user),
    );
  }
}
