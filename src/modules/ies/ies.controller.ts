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
import { Permission, RequirePermission, type AuthUser } from '../auth/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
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
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@Controller('ies')
export class IesController {
  constructor(private readonly iesService: IesService) {}

  @Post()
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Register an IES',
    description: 'Creates an IES as DRAFT with a unique tax id.',
  })
  @ApiCreatedResponse({
    description: 'IES created.',
    standardSchema: iesResponseSchema,
  })
  @ApiForbiddenResponse({ description: 'Requires the ADMIN role.' })
  @ApiConflictResponse({ description: 'The tax id is already registered.' })
  create(
    @Body({ schema: createIesSchema }) dto: CreateIesDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Ies> {
    return this.iesService.create(dto, user);
  }

  @Get()
  @Can.Anyone()
  @ApiOperation({
    summary: 'List IES',
    description: 'An IES_OPERATOR only gets its own IES.',
  })
  @ApiOkResponse({
    description: 'IES within the scope of the user.',
    standardSchema: iesListResponseSchema,
  })
  findAll(
    @Query({ schema: iesQuerySchema }) query: IesQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Ies[]> {
    return this.iesService.findAll(query, user);
  }

  @Get(':id')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Get an IES',
    description: 'Answers 404 when the IES is outside the scope of the user.',
  })
  @ApiOkResponse({
    description: 'IES details.',
    standardSchema: iesResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'IES not found.' })
  findOne(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<Ies> {
    return this.iesService.findOne(id, user);
  }

  @Patch(':id')
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Update an IES',
    description: 'Becoming ACTIVE requires a PUBLISHED grading model.',
  })
  @ApiOkResponse({
    description: 'IES updated.',
    standardSchema: iesResponseSchema,
  })
  @ApiForbiddenResponse({ description: 'Requires the ADMIN role.' })
  @ApiNotFoundResponse({ description: 'IES not found.' })
  @ApiConflictResponse({
    description: 'Duplicate tax id or IES without a PUBLISHED model.',
  })
  update(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updateIesSchema }) dto: UpdateIesDto,
    @CurrentUser() user: AuthUser,
  ): Promise<Ies> {
    return this.iesService.update(id, dto, user);
  }
}
