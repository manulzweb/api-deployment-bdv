import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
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
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { Permission } from '../../common/enums/index.js';
import { paginationSchema } from '../../common/schemas/pagination.schema.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type { CreatePlanDto } from './dto/create-plan.dto.js';
import type { PlanQueryDto } from './dto/plan-query.dto.js';
import type {
  PlanDetailResponseDto,
  PlanListResponseDto,
} from './dto/plan-response.dto.js';
import type { PlanVersionListResponseDto } from './dto/plan-version-response.dto.js';
import type { UpdatePlanDto } from './dto/update-plan.dto.js';
import { CondonationPlanMapper } from './mapper/condonation-plan.mapper.js';
import { createPlanSchema } from './schemas/create-plan.schema.js';
import { planQuerySchema } from './schemas/plan-query.schema.js';
import {
  planDetailResponseSchema,
  planListResponseSchema,
} from './schemas/plan-response.schema.js';
import { planVersionListResponseSchema } from './schemas/plan-version-response.schema.js';
import { updatePlanSchema } from './schemas/update-plan.schema.js';
import { CondonationPlansService } from './services/condonation-plans.service.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
/** Proposal phase of the condonation plan (HU-15, functional design F9). */
@ApiTags('Condonation plans')
@ApiBearerAuth()
@ConsolidatedRead('record')
@Controller('condonation-plans')
@ApiNotFoundResponse({
  description:
    'The plan, beneficiary or period does not exist or is outside the user scope.',
})
export class CondonationPlansController {
  constructor(private readonly plans: CondonationPlansService) {}

  @Post()
  // F9 step 1: only the operator creates it; the student completes it.
  @RequirePermission(Permission.PLAN_EDIT)
  @ApiOperation({
    summary: 'Create a condonation plan',
    description:
      'Creates a DRAFT plan for a beneficiary of the user scope. Activities come from the catalog; the "Other" item needs a description. The total intensity is the sum of the committed hours. 409 when the dates overlap another active plan of the beneficiary.',
  })
  @ApiCreatedResponse({
    description: 'The created plan.',
    standardSchema: planDetailResponseSchema,
  })
  @ApiBadRequestResponse({
    description:
      'Invalid data: dates out of order, unknown or inactive catalog item, or "Other" without description.',
  })
  @ApiConflictResponse({
    description: 'The dates overlap another active plan of the beneficiary.',
  })
  async create(
    @Body({ schema: createPlanSchema }) dto: CreatePlanDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanDetailResponseDto> {
    return CondonationPlanMapper.toDetail(await this.plans.create(dto, user));
  }

  @ConsolidatedRead()
  @Get()
  @RequirePermission(
    Permission.PLAN_EDIT,
    Permission.PLAN_APPROVE,
    Permission.PLAN_ACTIVITIES_RECORD,
  )
  @ApiOperation({
    summary: 'List condonation plans',
    description:
      'Plans of the user scope, newest first. An IES_OPERATOR gets the plans of its IES and a STUDENT only its own; to a STUDENT a REJECTED plan reads IN_REVIEW until the operator returns it.',
  })
  @ApiOkResponse({
    description: 'One page of plans.',
    standardSchema: planListResponseSchema,
  })
  async findAll(
    @Query({ schema: planQuerySchema }) query: PlanQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanListResponseDto> {
    return CondonationPlanMapper.toListResponse(
      await this.plans.findAll(query, user),
    );
  }

  @ConsolidatedRead('record')
  @Get(':id')
  @RequirePermission(
    Permission.PLAN_EDIT,
    Permission.PLAN_APPROVE,
    Permission.PLAN_ACTIVITIES_RECORD,
  )
  @ApiOperation({
    summary: 'Get a condonation plan',
    description:
      'The plan, its committed activities and its consolidated hours (executed against committed).',
  })
  @ApiOkResponse({
    description: 'The plan detail.',
    standardSchema: planDetailResponseSchema,
  })
  async findOne(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanDetailResponseDto> {
    return CondonationPlanMapper.toDetail(await this.plans.findOne(id, user));
  }

  @Patch(':id')
  @RequirePermission(Permission.PLAN_EDIT)
  @ApiOperation({
    summary: 'Correct a condonation plan',
    description:
      'Edits a DRAFT, REJECTED, RETURNED or CORRECTED plan. `activities`, when present, replaces the whole list. At least one field is required.',
  })
  @ApiOkResponse({
    description: 'The corrected plan.',
    standardSchema: planDetailResponseSchema,
  })
  @ApiBadRequestResponse({ description: 'Invalid plan data.' })
  @ApiConflictResponse({ description: 'The plan is locked by its status.' })
  async update(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updatePlanSchema }) dto: UpdatePlanDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanDetailResponseDto> {
    return CondonationPlanMapper.toDetail(
      await this.plans.update(id, dto, user),
    );
  }

  @ConsolidatedRead('record')
  @Get(':id/versions')
  @RequirePermission(Permission.PLAN_EDIT, Permission.PLAN_APPROVE)
  @ApiOperation({
    summary: 'List the versions of a condonation plan',
    description:
      'Immutable snapshots of each submission to review, newest first, with the outcome of their review.',
  })
  @ApiOkResponse({
    description: 'One page of versions.',
    standardSchema: planVersionListResponseSchema,
  })
  async findVersions(
    @Param('id', { schema: identifierSchema }) id: string,
    @Query({ schema: paginationSchema }) pagination: PaginationQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanVersionListResponseDto> {
    return CondonationPlanMapper.toVersionList(
      await this.plans.findVersions(id, pagination, user),
    );
  }
}
