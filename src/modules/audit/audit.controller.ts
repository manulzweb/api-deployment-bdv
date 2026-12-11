import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditService } from './audit.service.js';
import { Permiso, Requiere } from '../../auth/index.js';
import { PaginationDto } from './dto/pagination.dto.js';
import { QueryAuditLogDto } from './dto/query-audit-log.dto.js';
import {
  resolveUser,
  type AuthenticatedRequest,
  type AuditUser,
} from './types/audit.types.js';

/**
 * Read-only endpoints. There are no public POST/PUT/PATCH/DELETE routes over
 * the audit log: writes happen only through AuditInterceptor and trusted
 * internal code.
 */
@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  // Protected by the HU-23 authorization guard through `Permiso.BITACORA_VER`.
  // Without a valid identity it responds 401; without the permission, 403.
  @Get()
  @Requiere(Permiso.BITACORA_VER)
  @ApiOperation({
    description:
      'Consulta los registros de auditoría según el alcance del usuario.',
  })
  async list(
    @Query() query: QueryAuditLogDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const user = this.getUser(request);
    return this.auditService.findAuditLogs(query, user);
  }

  // Protected by the HU-23 authorization guard through `Permiso.BITACORA_VER`.
  @Get('student/:studentId')
  @Requiere(Permiso.BITACORA_VER)
  @ApiOperation({
    description: 'Consulta el historial de auditoría de un estudiante.',
  })
  async history(
    @Param('studentId', new ParseUUIDPipe()) studentId: string,
    @Query() query: PaginationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const user = this.getUser(request);
    return this.auditService.findStudentHistory(studentId, query, user);
  }

  private getUser(request: AuthenticatedRequest): AuditUser {
    const user = resolveUser(request.user);
    if (!user) {
      throw new UnauthorizedException(
        'Se requiere un usuario autenticado para consultar la auditoría.',
      );
    }
    return user;
  }
}
