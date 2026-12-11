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
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Permiso, Requiere, type Usuario } from '../auth/index.js';
import { identifierSchema } from '../common/schemas/text.schema.js';
import type {
  AcademicPeriod,
  PeriodIesConfig,
} from './academic-periods.types.js';
import type { ClosePeriodDto } from './dto/close-period.dto.js';
import type { CreatePeriodDto } from './dto/create-period.dto.js';
import type { ExtendDeadlineDto } from './dto/extend-deadline.dto.js';
import type { PeriodQueryDto } from './dto/period-query.dto.js';
import type { ReopenPeriodDto } from './dto/reopen-period.dto.js';
import type { UpdatePeriodDto } from './dto/update-period.dto.js';
import { closePeriodSchema } from './schemas/close-period.schema.js';
import { createPeriodSchema } from './schemas/create-period.schema.js';
import { extendDeadlineSchema } from './schemas/extend-deadline.schema.js';
import { periodQuerySchema } from './schemas/period-query.schema.js';
import {
  periodIesConfigResponseSchema,
  periodListResponseSchema,
  periodResponseSchema,
} from './schemas/period-response.schema.js';
import { reopenPeriodSchema } from './schemas/reopen-period.schema.js';
import { updatePeriodSchema } from './schemas/update-period.schema.js';
import { AcademicPeriodsService } from './services/academic-periods.service.js';
import { PeriodIesService } from './services/period-ies.service.js';
import { PeriodLifecycleService } from './services/period-lifecycle.service.js';

@ApiTags('Periodos Académicos')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Datos de entrada inválidos.' })
@ApiForbiddenResponse({ description: 'El rol no tiene el permiso.' })
@Controller('periodos')
export class AcademicPeriodsController {
  constructor(
    private readonly periods: AcademicPeriodsService,
    private readonly lifecycle: PeriodLifecycleService,
    private readonly periodIes: PeriodIesService,
  ) {}

  @Post()
  @Requiere(Permiso.IES_CONFIGURAR)
  @ApiOperation({
    summary: 'Crear un periodo académico',
    description:
      'Crea el periodo en estado PROGRAMADO con un código único y fechas coherentes.',
  })
  @ApiCreatedResponse({
    description: 'Periodo creado.',
    standardSchema: periodResponseSchema,
  })
  @ApiConflictResponse({ description: 'El código ya existe.' })
  create(
    @Body({ schema: createPeriodSchema }) dto: CreatePeriodDto,
    @CurrentUser() user: Usuario,
  ): Promise<AcademicPeriod> {
    return this.periods.create(dto, user);
  }

  @Get()
  @Can.Anyone()
  @ApiOperation({
    summary: 'Listar periodos académicos',
    description: 'Filtra por estado o código, del más reciente al más antiguo.',
  })
  @ApiOkResponse({
    description: 'Periodos encontrados.',
    standardSchema: periodListResponseSchema,
  })
  findAll(
    @Query({ schema: periodQuerySchema }) query: PeriodQueryDto,
  ): Promise<AcademicPeriod[]> {
    return this.periods.findAll(query);
  }

  @Get(':id')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Consultar un periodo académico',
    description: 'Obtiene el detalle de un periodo.',
  })
  @ApiOkResponse({
    description: 'Detalle del periodo.',
    standardSchema: periodResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Periodo no encontrado.' })
  findOne(
    @Param('id', { schema: identifierSchema }) id: string,
  ): Promise<AcademicPeriod> {
    return this.periods.findOne(id);
  }

  @Patch(':id')
  @Requiere(Permiso.IES_CONFIGURAR)
  @ApiOperation({
    summary: 'Actualizar un periodo académico',
    description: 'Las fechas de un periodo CERRADO no se pueden editar.',
  })
  @ApiOkResponse({
    description: 'Periodo actualizado.',
    standardSchema: periodResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Periodo no encontrado.' })
  @ApiConflictResponse({ description: 'Código duplicado o periodo CERRADO.' })
  update(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updatePeriodSchema }) dto: UpdatePeriodDto,
    @CurrentUser() user: Usuario,
  ): Promise<AcademicPeriod> {
    return this.periods.update(id, dto, user);
  }

  @Post(':id/abrir')
  @HttpCode(HttpStatus.OK)
  @Requiere(Permiso.IES_CONFIGURAR)
  @ApiOperation({
    summary: 'Abrir un periodo académico',
    description:
      'Pasa el periodo de PROGRAMADO a ABIERTO y avisa a los demás módulos.',
  })
  @ApiOkResponse({
    description: 'Periodo abierto.',
    standardSchema: periodResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Periodo no encontrado.' })
  @ApiConflictResponse({ description: 'El periodo no está PROGRAMADO.' })
  open(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: Usuario,
  ): Promise<AcademicPeriod> {
    return this.lifecycle.open(id, user);
  }

  @Post(':id/cerrar')
  @HttpCode(HttpStatus.OK)
  @Requiere(Permiso.PERIODO_CIERRE_APROBAR)
  @ApiOperation({
    summary: 'Cerrar un periodo académico',
    description:
      'Pasa el periodo de ABIERTO a CERRADO para toda la plataforma.',
  })
  @ApiOkResponse({
    description: 'Periodo cerrado.',
    standardSchema: periodResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Periodo no encontrado.' })
  @ApiConflictResponse({ description: 'El periodo no está ABIERTO.' })
  close(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: closePeriodSchema }) dto: ClosePeriodDto,
    @CurrentUser() user: Usuario,
  ): Promise<AcademicPeriod> {
    return this.lifecycle.close(id, dto, user);
  }

  @Post(':id/reabrir')
  @HttpCode(HttpStatus.OK)
  @Requiere(Permiso.PERIODO_REABRIR)
  @ApiOperation({
    summary: 'Reabrir un periodo académico',
    description:
      'Pasa el periodo de CERRADO a ABIERTO con un motivo obligatorio.',
  })
  @ApiOkResponse({
    description: 'Periodo reabierto.',
    standardSchema: periodResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Periodo no encontrado.' })
  @ApiConflictResponse({ description: 'El periodo no está CERRADO.' })
  reopen(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: reopenPeriodSchema }) dto: ReopenPeriodDto,
    @CurrentUser() user: Usuario,
  ): Promise<AcademicPeriod> {
    return this.lifecycle.reopen(id, dto, user);
  }

  @Post(':periodoId/ies/:iesId/ampliar-plazo')
  @HttpCode(HttpStatus.OK)
  @Requiere(Permiso.IES_CONFIGURAR)
  @ApiOperation({
    summary: 'Ampliar el plazo de carga de una IES',
    description:
      'Exige un motivo y una fecha posterior al plazo vigente de la IES.',
  })
  @ApiOkResponse({
    description: 'Plazo ampliado.',
    standardSchema: periodIesConfigResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Periodo o IES no encontrados.' })
  @ApiConflictResponse({
    description: 'El periodo está cerrado, en general o para la IES.',
  })
  extendDeadline(
    @Param('periodoId', { schema: identifierSchema }) periodoId: string,
    @Param('iesId', { schema: identifierSchema }) iesId: string,
    @Body({ schema: extendDeadlineSchema }) dto: ExtendDeadlineDto,
    @CurrentUser() user: Usuario,
  ): Promise<PeriodIesConfig> {
    return this.periodIes.extendDeadline({ periodoId, iesId }, dto, user);
  }

  @Post(':periodoId/ies/:iesId/cerrar')
  @HttpCode(HttpStatus.OK)
  @Requiere(Permiso.PERIODO_CIERRE_APROBAR, Permiso.PERIODO_CIERRE_SOLICITAR)
  @ApiOperation({
    summary: 'Cerrar un periodo académico para una IES',
    description: 'Un OPERADOR solo puede cerrar el periodo de su propia IES.',
  })
  @ApiOkResponse({
    description: 'Periodo cerrado para la IES.',
    standardSchema: periodIesConfigResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Periodo o IES no encontrados.' })
  @ApiConflictResponse({
    description: 'El periodo no está ABIERTO o la IES ya lo cerró.',
  })
  closeForIes(
    @Param('periodoId', { schema: identifierSchema }) periodoId: string,
    @Param('iesId', { schema: identifierSchema }) iesId: string,
    @Body({ schema: closePeriodSchema }) dto: ClosePeriodDto,
    @CurrentUser() user: Usuario,
  ): Promise<PeriodIesConfig> {
    return this.periodIes.close({ periodoId, iesId }, dto, user);
  }
}
