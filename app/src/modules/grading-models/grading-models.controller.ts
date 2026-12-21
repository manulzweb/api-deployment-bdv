import {
  createVersionSchema,
  type CreateVersionDto,
} from './schemas/create-version.schema.js';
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
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type { CreateGradingModelDto } from './dto/create-grading-model.dto.js';
import type { GradingModelQueryDto } from './dto/grading-model-query.dto.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { paginationSchema } from '../../common/schemas/pagination.schema.js';
import type {
  GradingModelListResponseDto,
  GradingModelResponseDto,
  TemplateListResponseDto,
  VersionResponseDto,
} from './dto/grading-model-response.dto.js';
import type { UpdateVersionDto } from './dto/update-version.dto.js';
import { GradingModelMapper } from './mapper/grading-model.mapper.js';
import { createGradingModelSchema } from './schemas/create-grading-model.schema.js';
import { gradingModelQuerySchema } from './schemas/grading-model-query.schema.js';
import {
  gradingModelListResponseSchema,
  gradingModelResponseSchema,
  versionResponseSchema,
} from './schemas/grading-model-response.schema.js';
import { templateListResponseSchema } from './schemas/template-response.schema.js';
import { updateVersionSchema } from './schemas/update-version.schema.js';
import { GradingModelPublicationService } from './services/grading-model-publication.service.js';
import { GradingModelsService } from './services/grading-models.service.js';

@ApiTags('Grading Models')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@ApiForbiddenResponse({ description: 'The role lacks the permission.' })
@Controller()
export class GradingModelsController {
  constructor(
    private readonly gradingModels: GradingModelsService,
    private readonly publication: GradingModelPublicationService,
  ) {}

  @Get('grading-model-templates')
  @RequirePermission(Permission.GRADING_MODEL_CONFIGURE)
  @ApiOperation({
    summary: 'List the grading model templates',
    description:
      'Suggested M1–M4 models and the average; each body is a valid POST /grading-models body.',
  })
  @ApiOkResponse({
    description: 'Templates.',
    standardSchema: templateListResponseSchema,
  })
  templates(
    @Query({ schema: paginationSchema }) pagination: PaginationQueryDto,
  ): TemplateListResponseDto {
    return GradingModelMapper.toTemplatePageResponse(
      this.gradingModels.findTemplates(pagination),
    );
  }

  @Post('grading-models')
  @RequirePermission(Permission.GRADING_MODEL_CONFIGURE)
  @ApiOperation({
    summary: 'Create a grading model',
    description:
      'Creates the model with its version 1 as a DRAFT. Only an administrator edits the catalog.',
  })
  @ApiCreatedResponse({
    description:
      'Model created; `versions[0].id` is its DRAFT version, to edit and publish.',
    standardSchema: gradingModelResponseSchema,
  })
  @ApiConflictResponse({ description: 'The code already exists.' })
  async create(
    @Body({ schema: createGradingModelSchema }) dto: CreateGradingModelDto,
    @CurrentUser() user: AuthUser,
  ): Promise<GradingModelResponseDto> {
    const { model, version } = await this.gradingModels.create(dto, user);
    return GradingModelMapper.toModelResponse({ model, versions: [version] });
  }

  @Get('grading-models')
  @Can.Anyone()
  @ApiOperation({
    summary: 'List grading models',
    description: 'Filters by type or by code and name, sorted by code.',
  })
  @ApiOkResponse({
    description: 'Models with a summary of their versions.',
    standardSchema: gradingModelListResponseSchema,
  })
  async findAll(
    @Query({ schema: gradingModelQuerySchema }) query: GradingModelQueryDto,
  ): Promise<GradingModelListResponseDto> {
    return GradingModelMapper.toModelPageResponse(
      await this.gradingModels.findAll(query),
    );
  }

  @Get('grading-models/:id')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Get a grading model',
    description: 'Returns the model with a summary of its versions.',
  })
  @ApiOkResponse({
    description: 'Model details.',
    standardSchema: gradingModelResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Model not found.' })
  async findModel(
    @Param('id', { schema: identifierSchema }) id: string,
  ): Promise<GradingModelResponseDto> {
    return GradingModelMapper.toModelResponse(
      await this.gradingModels.findModel(id),
    );
  }

  @Get('grading-model-versions/:id')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Get a grading model version',
    description:
      'Returns the scale, rules, cutoffs or grades and rules of a version.',
  })
  @ApiOkResponse({
    description: 'Version details.',
    standardSchema: versionResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Version not found.' })
  async findVersion(
    @Param('id', { schema: identifierSchema }) id: string,
  ): Promise<VersionResponseDto> {
    return GradingModelMapper.toVersionResponse(
      await this.gradingModels.findVersion(id),
    );
  }

  @Post('grading-model-versions')
  @RequirePermission(Permission.GRADING_MODEL_CONFIGURE)
  @ApiOperation({
    summary: 'Copy the latest published grading model into a new draft',
    description:
      'Only administrators may start a revision. Existing assignments remain in force until a new version is published and assigned.',
  })
  @ApiCreatedResponse({
    description: 'Independent draft with fresh component and rule identifiers.',
    standardSchema: versionResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Source version not found.' })
  @ApiConflictResponse({
    description:
      'The source is not the latest published version or a draft already exists.',
  })
  async createVersion(
    @Body({ schema: createVersionSchema }) dto: CreateVersionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<VersionResponseDto> {
    return GradingModelMapper.toVersionResponse(
      await this.gradingModels.revise(dto, user),
    );
  }

  @Patch('grading-model-versions/:id')
  @RequirePermission(Permission.GRADING_MODEL_CONFIGURE)
  @ApiOperation({
    summary: 'Edit a DRAFT version',
    description:
      'Replaces the whole content of the version. A PUBLISHED version cannot change.',
  })
  @ApiOkResponse({
    description: 'Version updated.',
    standardSchema: versionResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Version not found.' })
  @ApiConflictResponse({ description: 'The version is not a DRAFT.' })
  async updateDraft(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updateVersionSchema }) dto: UpdateVersionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<VersionResponseDto> {
    return GradingModelMapper.toVersionResponse(
      await this.gradingModels.updateDraft(id, dto, user),
    );
  }

  @Post('grading-model-versions/:id/publish')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.GRADING_MODEL_CONFIGURE)
  @ApiOperation({
    summary: 'Publish a DRAFT version',
    description:
      'Checks the blocking rules (scale, weights that add up to 100…) and freezes the version.',
  })
  @ApiOkResponse({
    description: 'Version published.',
    standardSchema: versionResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Version not found.' })
  @ApiConflictResponse({ description: 'The version is not a DRAFT.' })
  async publish(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<VersionResponseDto> {
    return GradingModelMapper.toVersionResponse(
      await this.publication.publish(id, user),
    );
  }
}
