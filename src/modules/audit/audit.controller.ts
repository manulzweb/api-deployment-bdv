import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { AuditService } from './audit.service.js';
import { PaginationDto } from './dto/pagination.dto.js';
import { QueryBitacoraDto } from './dto/query-bitacora.dto.js';
import {
  resolverUsuario,
  type RequestConUsuario,
  type UsuarioAuditoria,
} from './types/audit.types.js';

/**
 * Endpoints de sólo lectura. No existen POST/PUT/PATCH/DELETE públicos sobre
 * la bitácora: la escritura ocurre únicamente vía AuditInterceptor y código
 * interno de confianza.
 */
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  // TODO(auth): cuando el compañero suba src/modules/auth, conectar aquí:
  //   @UseGuards(JwtAuthGuard, RolesGuard)
  //   @Roles('ADMIN')
  // y agregar los imports correspondientes. Mientras tanto el endpoint falla
  // cerrado (401) si no hay request.user, para no exponer auditoría.
  @Get()
  @ApiOperation({
    description: 'Consulta la bitácora según el alcance del usuario.',
  })
  async listar(
    @Query() query: QueryBitacoraDto,
    @Req() request: RequestConUsuario,
  ) {
    const usuario = this.obtenerUsuario(request);
    return this.auditService.buscarBitacoraGeneral(query, usuario);
  }

  // TODO(auth): proteger con JwtAuthGuard y RolesGuard (ADMIN, SUPERVISOR,
  // OPERADOR_IES o CONSULTA según la matriz de permisos que defina Auth).
  @Get('estudiante/:estudianteId')
  @ApiOperation({
    description: 'Consulta el historial de auditoría de un estudiante.',
  })
  async historial(
    @Param('estudianteId', new ParseUUIDPipe()) estudianteId: string,
    @Query() query: PaginationDto,
    @Req() request: RequestConUsuario,
  ) {
    const usuario = this.obtenerUsuario(request);
    return this.auditService.buscarHistorialEstudiante(
      estudianteId,
      query,
      usuario,
    );
  }

  private obtenerUsuario(request: RequestConUsuario): UsuarioAuditoria {
    const usuario = resolverUsuario(request.user);
    if (!usuario) {
      throw new UnauthorizedException(
        'Se requiere un usuario autenticado para consultar la auditoría.',
      );
    }
    return usuario;
  }
}
