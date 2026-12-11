import {
  Body,
  Controller,
  Get,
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
import type { CreateIesDto } from './dto/create-ies.dto.js';
import type { IesQueryDto } from './dto/ies-query.dto.js';
import type { UpdateIesDto } from './dto/update-ies.dto.js';
import { IesService } from './ies.service.js';
import type { Ies } from './ies.types.js';
import { createIesSchema } from './schemas/create-ies.schema.js';
import { iesQuerySchema } from './schemas/ies-query.schema.js';
import {
  iesListResponseSchema,
  iesResponseSchema,
} from './schemas/ies-response.schema.js';
import { updateIesSchema } from './schemas/update-ies.schema.js';

@ApiTags('IES')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Datos de entrada inválidos.' })
@Controller('ies')
export class IesController {
  constructor(private readonly iesService: IesService) {}

  @Post()
  @Requiere(Permiso.IES_CONFIGURAR)
  @ApiOperation({
    summary: 'Registrar una IES',
    description: 'Crea una IES en estado BORRADOR con un NIT único.',
  })
  @ApiCreatedResponse({
    description: 'IES creada.',
    standardSchema: iesResponseSchema,
  })
  @ApiForbiddenResponse({ description: 'Requiere el rol ADMIN.' })
  @ApiConflictResponse({ description: 'El NIT ya está registrado.' })
  create(
    @Body({ schema: createIesSchema }) dto: CreateIesDto,
    @CurrentUser() user: Usuario,
  ): Promise<Ies> {
    return this.iesService.create(dto, user);
  }

  @Get()
  @Can.Anyone()
  @ApiOperation({
    summary: 'Listar IES',
    description: 'Un OPERADOR solo obtiene su propia IES.',
  })
  @ApiOkResponse({
    description: 'IES dentro del alcance del usuario.',
    standardSchema: iesListResponseSchema,
  })
  findAll(
    @Query({ schema: iesQuerySchema }) query: IesQueryDto,
    @CurrentUser() user: Usuario,
  ): Promise<Ies[]> {
    return this.iesService.findAll(query, user);
  }

  @Get(':id')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Consultar una IES',
    description: 'Responde 404 si la IES está fuera del alcance del usuario.',
  })
  @ApiOkResponse({
    description: 'Detalle de la IES.',
    standardSchema: iesResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'IES no encontrada.' })
  findOne(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: Usuario,
  ): Promise<Ies> {
    return this.iesService.findOne(id, user);
  }

  @Patch(':id')
  @Requiere(Permiso.IES_CONFIGURAR)
  @ApiOperation({
    summary: 'Actualizar una IES',
    description: 'Pasar a ACTIVA exige un modelo de calificación PUBLICADO.',
  })
  @ApiOkResponse({
    description: 'IES actualizada.',
    standardSchema: iesResponseSchema,
  })
  @ApiForbiddenResponse({ description: 'Requiere el rol ADMIN.' })
  @ApiNotFoundResponse({ description: 'IES no encontrada.' })
  @ApiConflictResponse({
    description: 'NIT duplicado o IES sin modelo PUBLICADO.',
  })
  update(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updateIesSchema }) dto: UpdateIesDto,
    @CurrentUser() user: Usuario,
  ): Promise<Ies> {
    return this.iesService.update(id, dto, user);
  }
}
