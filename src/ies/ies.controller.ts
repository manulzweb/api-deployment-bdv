import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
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
import { CreateIesDto } from './dto/create-ies.dto.js';
import { IesResponseDto } from './dto/ies-response.dto.js';
import { ListIesQueryDto } from './dto/list-ies-query.dto.js';
import { UpdateIesDto } from './dto/update-ies.dto.js';
import { IesService } from './ies.service.js';
import type { IesEntity, RequestActor } from './ies.types.js';

interface AuthenticatedRequest extends Request {
  user?: RequestActor;
}

@ApiTags('IES')
@ApiBearerAuth()
@Controller('api/ies')
export class IesController {
  constructor(private readonly iesService: IesService) {}

  @Post()
  @ApiOperation({
    summary: 'Registrar una nueva IES',
    description:
      'Crea una Institución de Educación Superior en estado BORRADOR validando unicidad de NIT.',
  })
  @ApiCreatedResponse({
    description: 'IES creada exitosamente en estado BORRADOR.',
    type: IesResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Datos de entrada inválidos.' })
  @ApiForbiddenResponse({
    description: 'El rol autenticado no tiene permisos para crear IES.',
  })
  @ApiConflictResponse({
    description: 'Ya existe una IES registrada con el mismo NIT.',
  })
  async create(
    @Body() dto: CreateIesDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<IesEntity> {
    return this.iesService.create(dto, req?.user);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar IES',
    description:
      'Lista las IES registradas. Para OPERADOR_IES solo retorna su propia institución.',
  })
  @ApiOkResponse({
    description: 'Listado de IES obtenido exitosamente.',
    type: [IesResponseDto],
  })
  @ApiBadRequestResponse({ description: 'Parámetros de consulta inválidos.' })
  @ApiForbiddenResponse({
    description: 'Usuario OPERADOR_IES sin iesId asignado.',
  })
  async findAll(
    @Query() query: ListIesQueryDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<IesEntity[]> {
    return this.iesService.findAll(query, req?.user);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Consultar detalle de una IES',
    description:
      'Obtiene una IES por identificador. Un OPERADOR_IES solo puede consultar su propia IES.',
  })
  @ApiParam({ name: 'id', description: 'Identificador único de la IES' })
  @ApiOkResponse({
    description: 'Detalle de la IES encontrado.',
    type: IesResponseDto,
  })
  @ApiForbiddenResponse({
    description: 'Intento de acceso a una IES diferente a la asignada.',
  })
  @ApiNotFoundResponse({ description: 'IES no encontrada.' })
  async findOne(
    @Param('id') id: string,
    @Req() req?: AuthenticatedRequest,
  ): Promise<IesEntity> {
    return this.iesService.findOne(id, req?.user);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Actualizar una IES',
    description:
      'Actualiza nombre, NIT, datos de contacto o estado. No permite pasar manualmente a ACTIVA sin un modelo PUBLICADO.',
  })
  @ApiParam({ name: 'id', description: 'Identificador único de la IES' })
  @ApiOkResponse({
    description: 'IES actualizada exitosamente.',
    type: IesResponseDto,
  })
  @ApiBadRequestResponse({ description: 'Datos de actualización inválidos.' })
  @ApiForbiddenResponse({
    description: 'El rol autenticado no puede modificar IES.',
  })
  @ApiNotFoundResponse({ description: 'IES no encontrada.' })
  @ApiConflictResponse({
    description:
      'NIT duplicado o intento de activar la IES sin un modelo de calificación publicado.',
  })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateIesDto,
    @Req() req?: AuthenticatedRequest,
  ): Promise<IesEntity> {
    return this.iesService.update(id, dto, req?.user);
  }
}
