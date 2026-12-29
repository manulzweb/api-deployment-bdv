import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Permission } from '../../common/enums/index.js';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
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
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type { CreateIesDto } from './dto/create-ies.dto.js';
import type { IesQueryDto } from './dto/ies-query.dto.js';
import type { UpdateIesDto } from './dto/update-ies.dto.js';
import { IesService } from './ies.service.js';
import type {
  IesListResponseDto,
  IesResponseDto,
  OwnIesResponseDto,
} from './dto/ies-response.dto.js';
import { IesMapper } from './mapper/ies.mapper.js';
import { createIesSchema } from './schemas/create-ies.schema.js';
import { iesQuerySchema } from './schemas/ies-query.schema.js';
import {
  iesListResponseSchema,
  iesResponseSchema,
  ownIesResponseSchema,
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
  async create(
    @Body({ schema: createIesSchema }) dto: CreateIesDto,
    @CurrentUser() user: AuthUser,
  ): Promise<IesResponseDto> {
    return IesMapper.toResponse(await this.iesService.create(dto, user));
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
  async findAll(
    @Query({ schema: iesQuerySchema }) query: IesQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<IesListResponseDto> {
    return IesMapper.toPageResponse(await this.iesService.findAll(query, user));
  }

  // Declared before ':id', which would otherwise take "mine" as an identifier.
  @Get('mine')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Get the name of the own IES',
    description:
      'For operators and students: only the id and the name of their IES.',
  })
  @ApiOkResponse({
    description: 'Id and name of the IES of the user.',
    standardSchema: ownIesResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'The user belongs to no IES.' })
  findOwn(@CurrentUser() user: AuthUser): Promise<OwnIesResponseDto> {
    return this.iesService.findOwn(user);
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
  async findOne(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<IesResponseDto> {
    return IesMapper.toResponse(await this.iesService.findOne(id, user));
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
  async update(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updateIesSchema }) dto: UpdateIesDto,
    @CurrentUser() user: AuthUser,
  ): Promise<IesResponseDto> {
    return IesMapper.toResponse(await this.iesService.update(id, dto, user));
  }
}
