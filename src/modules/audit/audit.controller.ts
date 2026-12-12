import { Permission } from '../../common/enums/index.js';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import { AuditService } from './audit.service.js';
import type { AuditLogPageResponseDto } from './dto/audit-log-response.dto.js';
import { AuditLogMapper } from './mapper/audit-log.mapper.js';
import type { AuditLogQueryDto } from './dto/audit-log-query.dto.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { auditLogPageSchema } from './schemas/audit-log-page.schema.js';
import { auditLogQuerySchema } from './schemas/audit-log-query.schema.js';
import { paginationSchema } from '../../common/schemas/pagination.schema.js';

/** Read only: the log is written by AuditInterceptor and trusted code. */
@ApiTags('Audit')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid filters.' })
@Controller('audit')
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

  @Get('student/:studentId')
  @ApiOperation({
    summary: 'Get the history of a student',
    description: 'Audit records of a student, newest first.',
  })
  @ApiOkResponse({
    description: 'Page of records.',
    standardSchema: auditLogPageSchema,
  })
  async history(
    @Param('studentId', { schema: identifierSchema }) studentId: string,
    @Query({ schema: paginationSchema }) pagination: PaginationQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AuditLogPageResponseDto> {
    return AuditLogMapper.toPageResponse(
      await this.auditService.findStudentHistory(studentId, pagination, user),
    );
  }
}
