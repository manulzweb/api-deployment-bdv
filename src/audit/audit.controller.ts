import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Permiso, Requiere, type Usuario } from '../auth/index.js';
import { identifierSchema } from '../common/schemas/text.schema.js';
import { AuditService, type AuditLogPage } from './audit.service.js';
import type { AuditLogQueryDto } from './dto/audit-log-query.dto.js';
import type { PaginationDto } from './dto/pagination.dto.js';
import { auditLogPageSchema } from './schemas/audit-log-page.schema.js';
import { auditLogQuerySchema } from './schemas/audit-log-query.schema.js';
import { paginationSchema } from './schemas/pagination.schema.js';

/** Read only: the log is written by AuditInterceptor and trusted code. */
@ApiTags('Audit')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Filtros inválidos.' })
@Controller('audit')
@Requiere(Permiso.BITACORA_VER)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @ApiOperation({
    summary: 'Consultar la bitácora',
    description: 'Registros de auditoría dentro del alcance del usuario.',
  })
  @ApiOkResponse({
    description: 'Página de registros.',
    standardSchema: auditLogPageSchema,
  })
  list(
    @Query({ schema: auditLogQuerySchema }) query: AuditLogQueryDto,
    @CurrentUser() user: Usuario,
  ): Promise<AuditLogPage> {
    return this.auditService.findAuditLogs(query, user);
  }

  @Get('student/:studentId')
  @ApiOperation({
    summary: 'Consultar el historial de un estudiante',
    description:
      'Registros de auditoría de un estudiante, del más reciente al más antiguo.',
  })
  @ApiOkResponse({
    description: 'Página de registros.',
    standardSchema: auditLogPageSchema,
  })
  history(
    @Param('studentId', { schema: identifierSchema }) studentId: string,
    @Query({ schema: paginationSchema }) pagination: PaginationDto,
    @CurrentUser() user: Usuario,
  ): Promise<AuditLogPage> {
    return this.auditService.findStudentHistory(studentId, pagination, user);
  }
}
