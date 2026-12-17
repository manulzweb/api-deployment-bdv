import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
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
import type { CreateAssignmentDto } from './dto/create-assignment.dto.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { paginationSchema } from '../../common/schemas/pagination.schema.js';
import type {
  AssignmentListResponseDto,
  AssignmentResponseDto,
} from './dto/grading-model-response.dto.js';
import { GradingModelMapper } from './mapper/grading-model.mapper.js';
import { createAssignmentSchema } from './schemas/create-assignment.schema.js';
import {
  assignmentListResponseSchema,
  assignmentResponseSchema,
} from './schemas/grading-model-response.schema.js';
import { GradingModelAssignmentsService } from './services/grading-model-assignments.service.js';

@ApiTags('Grading Models')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@ApiForbiddenResponse({ description: 'The role lacks the permission.' })
@Controller('ies/:iesId/grading-model-assignments')
export class GradingModelAssignmentsController {
  constructor(private readonly assignments: GradingModelAssignmentsService) {}

  @Post()
  @RequirePermission(Permission.GRADING_MODEL_CONFIGURE)
  @ApiOperation({
    summary: 'Put a grading model version in force for an IES',
    description:
      'Uses a PUBLISHED version from a period on, for the whole IES or one program, and closes the previous one. The first one activates the IES.',
  })
  @ApiCreatedResponse({
    description: 'Assignment registered.',
    standardSchema: assignmentResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'IES, version or period not found.' })
  @ApiConflictResponse({
    description:
      'The version is not PUBLISHED, the period is CLOSED or does not start after the current assignment.',
  })
  async assign(
    @Param('iesId', { schema: identifierSchema }) iesId: string,
    @Body({ schema: createAssignmentSchema }) dto: CreateAssignmentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AssignmentResponseDto> {
    return GradingModelMapper.toAssignmentResponse(
      await this.assignments.assign(iesId, dto, user),
    );
  }

  @Get()
  @Can.Anyone()
  @ApiOperation({
    summary: 'List the grading model assignments of an IES',
    description: 'Newest first. An operator only sees its own IES.',
  })
  @ApiOkResponse({
    description: 'Assignments of the IES.',
    standardSchema: assignmentListResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'IES not found.' })
  async findAll(
    @Param('iesId', { schema: identifierSchema }) iesId: string,
    @Query({ schema: paginationSchema }) pagination: PaginationQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AssignmentListResponseDto> {
    return GradingModelMapper.toAssignmentPageResponse(
      await this.assignments.findByIes(iesId, pagination, user),
    );
  }

  @Get(':id')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Get a grading model assignment of an IES',
    description: 'An operator only sees its own IES.',
  })
  @ApiOkResponse({
    description: 'Assignment details.',
    standardSchema: assignmentResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'IES or assignment not found.' })
  async findOne(
    @Param('iesId', { schema: identifierSchema }) iesId: string,
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<AssignmentResponseDto> {
    return GradingModelMapper.toAssignmentResponse(
      await this.assignments.findOne(iesId, id, user),
    );
  }
}
