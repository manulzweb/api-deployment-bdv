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
import {
  annulPlanSchema,
  closePlanSchema,
  closureSchema,
  reopenedClosureSchema,
  reopenPlanSchema,
} from './schemas/closure.schema.js';
import type {
  AnnulPlanDto,
  ClosureDto,
  ClosePlanDto,
  ReopenedClosureDto,
  ReopenPlanDto,
} from './dto/closure.dto.js';
import type { EvaluatePlanDto } from './dto/evaluate-plan.dto.js';
import type { PlanDetailResponseDto } from './dto/plan-response.dto.js';
import type {
  ReturnPlanDto,
  SubmitCorrectionDto,
} from './dto/return-plan.dto.js';
import type { ReviewPlanDto } from './dto/review-plan.dto.js';
import { CondonationPlanMapper } from './mapper/condonation-plan.mapper.js';
import { evaluatePlanSchema } from './schemas/evaluate-plan.schema.js';
import { planDetailResponseSchema } from './schemas/plan-response.schema.js';
import {
  returnPlanSchema,
  submitCorrectionSchema,
} from './schemas/return-plan.schema.js';
import { reviewPlanSchema } from './schemas/review-plan.schema.js';
import { PlanWorkflowService } from './services/plan-workflow.service.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
/** Status flow of the condonation plan, in the order of functional design F9. */
@ApiTags('Condonation plans')
@ApiBearerAuth()
@ConsolidatedRead('record')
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
  @Post(':id/reopen')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PLAN_APPROVE)
  @ApiOperation({
    summary: 'Reopen the closing record of a condonation plan',
    description:
      'Administrators and supervisors only. Requires a reason; the graduate cause returns from CONDONATION to GRADUATION and the reopening is audited. 409 when the plan has no open closing record.',
  })
  @ApiOkResponse({
    description: 'The reopened closure',
    standardSchema: reopenedClosureSchema,
  })
  @ApiBadRequestResponse({ description: 'A reopening without a reason.' })
  async reopen(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: reopenPlanSchema }) dto: ReopenPlanDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ReopenedClosureDto> {
    return reopenedClosureSchema.parse(
      await this.closure.reopen(id, dto, user),
    );
  }

  @Post(':id/annul')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PLAN_APPROVE)
  @ApiOperation({
    summary: 'Annul a condonation plan',
    description:
      'Administrators and supervisors only. Any plan that is not COMPLETED becomes ANNULLED with a reason, so it no longer blocks the closure.',
  })
  @ApiOkResponse({
    description: 'The annulled plan.',
    standardSchema: planDetailResponseSchema,
  })
  @ApiBadRequestResponse({ description: 'An annulment without a reason.' })
  async annul(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: annulPlanSchema }) dto: AnnulPlanDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanDetailResponseDto> {
    return CondonationPlanMapper.toDetail(
      await this.workflow.annul(id, dto, user),
    );
  }

  @ConsolidatedRead('record')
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
      'DRAFT, REJECTED, RETURNED or CORRECTED to IN_REVIEW. Locks the plan and keeps an immutable snapshot as a new version; after a rejection the version number goes up by one. 409 when the dates overlap another active plan.',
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

  @Post(':id/return')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PLAN_EDIT)
  @ApiOperation({
    summary: 'Return a rejected condonation plan to its student',
    description:
      'REJECTED or CORRECTED to RETURNED. The observations tell the student what to correct; until then the student does not see the rejection.',
  })
  @ApiOkResponse({
    description: 'The returned plan.',
    standardSchema: planDetailResponseSchema,
  })
  @ApiBadRequestResponse({ description: 'A return without observations.' })
  async returnToStudent(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: returnPlanSchema }) dto: ReturnPlanDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanDetailResponseDto> {
    return CondonationPlanMapper.toDetail(
      await this.workflow.returnToStudent(id, dto, user),
    );
  }

  @Post(':id/submit-correction')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PLAN_ACTIVITIES_RECORD)
  @ApiOperation({
    summary: 'Submit the correction of a returned condonation plan',
    description:
      'RETURNED to CORRECTED, by the student of the plan. The operator checks it before sending the plan to review again.',
  })
  @ApiOkResponse({
    description: 'The corrected plan.',
    standardSchema: planDetailResponseSchema,
  })
  @ApiBadRequestResponse({ description: 'A correction without an answer.' })
  async submitCorrection(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: submitCorrectionSchema }) dto: SubmitCorrectionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PlanDetailResponseDto> {
    return CondonationPlanMapper.toDetail(
      await this.workflow.submitCorrection(id, dto, user),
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
