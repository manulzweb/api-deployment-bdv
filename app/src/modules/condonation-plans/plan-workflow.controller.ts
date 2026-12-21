import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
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
import { ClosureService } from './services/closure.service.js';
import { closePlanSchema, closureSchema } from './schemas/closure.schema.js';
import type { ClosureDto, ClosePlanDto } from './dto/closure.dto.js';
import type { EvaluatePlanDto } from './dto/evaluate-plan.dto.js';
import type { PlanDetailResponseDto } from './dto/plan-response.dto.js';
import type { ReviewPlanDto } from './dto/review-plan.dto.js';
import { CondonationPlanMapper } from './mapper/condonation-plan.mapper.js';
import { evaluatePlanSchema } from './schemas/evaluate-plan.schema.js';
import { planDetailResponseSchema } from './schemas/plan-response.schema.js';
import { reviewPlanSchema } from './schemas/review-plan.schema.js';
import { PlanWorkflowService } from './services/plan-workflow.service.js';

/** Status flow of the condonation plan, in the order of functional design F9. */
@ApiTags('Condonation plans')
@ApiBearerAuth()
@Controller('condonation-plans')
@ApiNotFoundResponse({
  description: 'The plan does not exist or is outside the user scope.',
})
@ApiConflictResponse({
  description:
    'The plan status does not allow this step, or it changed meanwhile.',
})
export class PlanWorkflowController {
  constructor(
    private readonly workflow: PlanWorkflowService,
    private readonly closure: ClosureService,
  ) {}

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PLAN_APPROVE)
  @ApiOperation({
    summary: 'Certify completed requirements and condone a graduate',
    description: 'Only administrators can issue the closing record.',
  })
  @ApiOkResponse({
    description: 'Closing record',
    standardSchema: closureSchema,
  })
  async close(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: closePlanSchema }) dto: ClosePlanDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ClosureDto> {
    return closureSchema.parse(await this.closure.close(id, dto, user));
  }
  @Get(':id/closure')
  @RequirePermission(Permission.REPORTS_VIEW)
  @ApiOperation({
    summary: 'Read the closing record of a condonation plan',
    description: 'Only the plan that closed the condonation has a record.',
  })
  @ApiOkResponse({
    description: 'Closing record',
    standardSchema: closureSchema,
  })
  async closureRecord(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<ClosureDto> {
    return closureSchema.parse(await this.closure.read(id, user));
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PLAN_EDIT)
  @ApiOperation({
    summary: 'Send a condonation plan to review',
    description:
      'DRAFT or REJECTED to IN_REVIEW. Locks the plan and keeps an immutable snapshot as a new version; after a rejection the version number goes up by one. 409 when the dates overlap another active plan.',
  })
  @ApiOkResponse({
    description: 'The plan in review.',
    standardSchema: planDetailResponseSchema,
  })
  async submit(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanDetailResponseDto> {
    return CondonationPlanMapper.toDetail(await this.workflow.submit(id, user));
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PLAN_APPROVE)
  @ApiOperation({
    summary: 'Approve or reject a condonation plan',
    description:
      'IN_REVIEW to APPROVED or REJECTED. A rejection requires observations and reopens the plan for the operator.',
  })
  @ApiOkResponse({
    description: 'The reviewed plan.',
    standardSchema: planDetailResponseSchema,
  })
  @ApiBadRequestResponse({ description: 'A rejection without observations.' })
  async review(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: reviewPlanSchema }) dto: ReviewPlanDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanDetailResponseDto> {
    return CondonationPlanMapper.toDetail(
      await this.workflow.review(id, dto, user),
    );
  }

  @Post(':id/submit-report')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PLAN_EDIT)
  @ApiOperation({
    summary: 'Submit the activity report of a condonation plan',
    description:
      'IN_PROGRESS to REPORT_SUBMITTED (phase 2). No more executed activities can be recorded.',
  })
  @ApiOkResponse({
    description: 'The plan with its report submitted.',
    standardSchema: planDetailResponseSchema,
  })
  async submitReport(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanDetailResponseDto> {
    return CondonationPlanMapper.toDetail(
      await this.workflow.submitReport(id, user),
    );
  }

  @Post(':id/evaluate')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PLAN_APPROVE)
  @ApiOperation({
    summary: 'Evaluate the activity report of a condonation plan',
    description:
      'REPORT_SUBMITTED to COMPLETED (GREEN), PARTIAL (YELLOW) or NOT_COMPLETED (RED). Closes the plan.',
  })
  @ApiOkResponse({
    description: 'The evaluated plan.',
    standardSchema: planDetailResponseSchema,
  })
  async evaluate(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: evaluatePlanSchema }) dto: EvaluatePlanDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanDetailResponseDto> {
    return CondonationPlanMapper.toDetail(
      await this.workflow.evaluate(id, dto, user),
    );
  }
}
