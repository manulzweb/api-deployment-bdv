import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Permission, RequirePermission, type AuthUser } from '../auth/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import { AuditService, type AuditLogPage } from './audit.service.js';
import type { AuditLogQueryDto } from './dto/audit-log-query.dto.js';
import type { PaginationDto } from './dto/pagination.dto.js';
import { auditLogPageSchema } from './schemas/audit-log-page.schema.js';
import { auditLogQuerySchema } from './schemas/audit-log-query.schema.js';
import { paginationSchema } from './schemas/pagination.schema.js';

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
  list(
    @Query({ schema: auditLogQuerySchema }) query: AuditLogQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AuditLogPage> {
    return this.auditService.findAuditLogs(query, user);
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
  history(
    @Param('studentId', { schema: identifierSchema }) studentId: string,
    @Query({ schema: paginationSchema }) pagination: PaginationDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AuditLogPage> {
    return this.auditService.findStudentHistory(studentId, pagination, user);
  }
}
