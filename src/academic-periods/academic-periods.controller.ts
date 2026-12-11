import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { AcademicPeriodsService } from './academic-periods.service.js';
import type {
  PeriodRequestActor,
  PeriodoEntity,
  PeriodoIesConfigEntity,
} from './academic-periods.types.js';
import {
  ClosePeriodoDto,
  ReopenPeriodoDto,
} from './dto/close-reopen-periodo.dto.js';
import { CreatePeriodoDto } from './dto/create-periodo.dto.js';
import { ExtendDeadlineDto } from './dto/extend-deadline.dto.js';
import { ListPeriodosQueryDto } from './dto/list-periodos-query.dto.js';
import {
  PeriodoIesConfigResponseDto,
  PeriodoResponseDto,
} from './dto/periodo-response.dto.js';
import { UpdatePeriodoDto } from './dto/update-periodo.dto.js';

interface AuthenticatedRequest extends Request {
  user?: PeriodRequestActor;
}

@ApiTags('Periodos Académicos')
@ApiBearerAuth()
@Controller('api/periodos')
export class AcademicPeriodsController {
  constructor(
    private readonly academicPeriodsService: AcademicPeriodsService,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Crear periodo académico',
    description:
      'Crea un periodo académico en estado PROGRAMADO validando unicidad de código y coherencia cronológica.',
  })
  @ApiCreatedResponse({
    description: 'Periodo académico creado exitosamente.',
    type: PeriodoResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'Fechas inválidas o inconsistentes cronológicamente.',
  })
  @ApiForbiddenResponse({ description: 'Requiere rol ADMIN.' })
  @ApiConflictResponse({ description: 'El código del periodo ya existe.' })
  async create(
    @Body() dto: CreatePeriodoDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<PeriodoEntity> {
    return this.academicPeriodsService.create(dto, req?.user);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar periodos académicos',
    description:
      'Lista los periodos académicos con filtros opcionales por estado o código.',
  })
  @ApiOkResponse({
    description: 'Listado de periodos académicos.',
    type: [PeriodoResponseDto],
  })
  @ApiBadRequestResponse({ description: 'Parámetros de consulta inválidos.' })
  async findAll(
    @Query() query: ListPeriodosQueryDto,
  ): Promise<PeriodoEntity[]> {
    return this.academicPeriodsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Consultar detalle de periodo académico',
    description: 'Obtiene el detalle de un periodo académico por su ID.',
  })
  @ApiParam({ name: 'id', description: 'Identificador del periodo académico' })
  @ApiOkResponse({
    description: 'Periodo académico encontrado.',
    type: PeriodoResponseDto,
  })
  @ApiNotFoundResponse({ description: 'Periodo académico no encontrado.' })
  async findOne(@Param('id') id: string): Promise<PeriodoEntity> {
    return this.academicPeriodsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar periodo académico',
    description:
      'Actualiza un periodo académico. No permite editar fechas estructurales si ya está en estado CERRADO.',
  })
  @ApiParam({ name: 'id', description: 'Identificador del periodo académico' })
  @ApiOkResponse({
    description: 'Periodo académico actualizado.',
    type: PeriodoResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Datos de actualización inválidos.' })
  @ApiForbiddenResponse({ description: 'Requiere rol ADMIN.' })
  @ApiNotFoundResponse({ description: 'Periodo académico no encontrado.' })
  @ApiConflictResponse({
    description:
      'Código duplicado o intento de editar fechas de un periodo CERRADO.',
  })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdatePeriodoDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<PeriodoEntity> {
    return this.academicPeriodsService.update(id, dto, req?.user);
  }

  @Post(':id/abrir')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Abrir periodo académico',
    description:
      'Cambia un periodo PROGRAMADO a ABIERTO, registra en bitácora y emite el evento `academic-period.opened` (solo ADMIN).',
  })
  @ApiParam({ name: 'id', description: 'Identificador del periodo académico' })
  @ApiOkResponse({
    description: 'Periodo abierto exitosamente.',
    type: PeriodoResponseDto,
  })
  @ApiForbiddenResponse({ description: 'Solo rol ADMIN puede abrir periodos.' })
  @ApiNotFoundResponse({ description: 'Periodo académico no encontrado.' })
  @ApiConflictResponse({
    description: 'El periodo no está en estado PROGRAMADO.',
  })
  async open(
    @Param('id') id: string,
    @Req() req?: AuthenticatedRequest,
  ): Promise<PeriodoEntity> {
    return this.academicPeriodsService.open(id, req?.user);
  }

  @Post(':periodoId/ies/:iesId/ampliar-plazo')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Ampliar plazo de carga de un periodo para una IES',
    description:
      'Crea o actualiza la configuración excepcional de plazo en `periodos_ies_config` con motivo obligatorio (solo ADMIN).',
  })
  @ApiParam({
    name: 'periodoId',
    description: 'Identificador del periodo académico',
  })
  @ApiParam({ name: 'iesId', description: 'Identificador de la IES' })
  @ApiOkResponse({
    description: 'Plazo ampliado para la IES exitosamente.',
    type: PeriodoIesConfigResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'nuevaFechaLimite no es posterior o falta motivo obligatorio.',
  })
  @ApiForbiddenResponse({ description: 'Solo rol ADMIN puede ampliar plazos.' })
  @ApiNotFoundResponse({ description: 'Periodo o IES no encontrada.' })
  @ApiConflictResponse({
    description: 'El periodo está cerrado globalmente o ya cerró para esa IES.',
  })
  async extendDeadline(
    @Param('periodoId') periodoId: string,
    @Param('iesId') iesId: string,
    @Body() dto: ExtendDeadlineDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<PeriodoIesConfigEntity> {
    return this.academicPeriodsService.extendDeadline(
      periodoId,
      iesId,
      dto,
      req?.user,
    );
  }

  @Post(':id/cerrar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cerrar periodo académico globalmente',
    description:
      'Cambia un periodo ABIERTO a CERRADO para toda la plataforma y registra en bitácora.',
  })
  @ApiParam({ name: 'id', description: 'Identificador del periodo académico' })
  @ApiBody({ type: ClosePeriodoDto, required: false })
  @ApiOkResponse({
    description: 'Periodo cerrado globalmente.',
    type: PeriodoResponseDto,
  })
  @ApiForbiddenResponse({ description: 'Requiere rol ADMIN.' })
  @ApiNotFoundResponse({ description: 'Periodo académico no encontrado.' })
  @ApiConflictResponse({ description: 'El periodo no está en estado ABIERTO.' })
  async closeGlobal(
    @Param('id') id: string,
    @Body() dto?: ClosePeriodoDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<PeriodoEntity> {
    return this.academicPeriodsService.closeGlobal(id, dto, req?.user);
  }

  @Post(':periodoId/ies/:iesId/cerrar')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cerrar periodo académico para una IES puntual',
    description:
      'Marca el periodo como cerrado para una IES específica en `periodos_ies_config` y registra en bitácora.',
  })
  @ApiParam({
    name: 'periodoId',
    description: 'Identificador del periodo académico',
  })
  @ApiParam({ name: 'iesId', description: 'Identificador de la IES' })
  @ApiBody({ type: ClosePeriodoDto, required: false })
  @ApiOkResponse({
    description: 'Periodo cerrado para la IES exitosamente.',
    type: PeriodoIesConfigResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Sin permiso para cerrar el periodo de esta IES.',
  })
  @ApiNotFoundResponse({ description: 'Periodo o IES no encontrada.' })
  @ApiConflictResponse({
    description: 'El periodo no está ABIERTO o ya está cerrado para esa IES.',
  })
  async closeForIes(
    @Param('periodoId') periodoId: string,
    @Param('iesId') iesId: string,
    @Body() dto?: ClosePeriodoDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<PeriodoIesConfigEntity> {
    return this.academicPeriodsService.closeForIes(
      periodoId,
      iesId,
      dto,
      req?.user,
    );
  }

  @Post(':id/reabrir')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reabrir periodo académico cerrado',
    description:
      'Reabre excepcionalmente un periodo CERRADO exigiendo rol ADMIN y motivo obligatorio.',
  })
  @ApiParam({ name: 'id', description: 'Identificador del periodo académico' })
  @ApiOkResponse({
    description: 'Periodo reabierto exitosamente.',
    type: PeriodoResponseDto,
  })
  @ApiBadRequestResponse({
    description: 'El motivo de reapertura es obligatorio.',
  })
  @ApiForbiddenResponse({
    description: 'Solo rol ADMIN puede reabrir periodos.',
  })
  @ApiNotFoundResponse({ description: 'Periodo académico no encontrado.' })
  @ApiConflictResponse({ description: 'El periodo no está en estado CERRADO.' })
  async reopen(
    @Param('id') id: string,
    @Body() dto: ReopenPeriodoDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<PeriodoEntity> {
    return this.academicPeriodsService.reopen(id, dto, req?.user);
  }
}
