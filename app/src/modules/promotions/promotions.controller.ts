import { ImprovementService } from './services/improvement.service.js';
import { improvementSchema } from './schemas/improvement.schema.js';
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
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type {
  AdjustPromotionEvaluationDto,
  ApprovePromotionExceptionDto,
  CreatePromotionExceptionDto,
  EvaluatePromotionsDto,
  ExecutePromotionsDto,
  RejectPromotionExceptionDto,
} from './dto/promotion-input.dto.js';
import type {
  PromotionEvaluationQueryDto,
  PromotionExceptionQueryDto,
  PromotionQueryDto,
} from './dto/promotion-query.dto.js';
import type {
  PromotionEvaluationItemResponseDto,
  PromotionEvaluationListResponseDto,
  PromotionEvaluationRunResponseDto,
  PromotionExceptionItemResponseDto,
  PromotionExceptionListResponseDto,
  PromotionExecutionResponseDto,
  PromotionItemResponseDto,
  PromotionListResponseDto,
} from './dto/promotion-response.dto.js';
import { PromotionMapper } from './mapper/promotion.mapper.js';
import {
  adjustPromotionEvaluationSchema,
  approvePromotionExceptionSchema,
  createPromotionExceptionSchema,
  evaluatePromotionsSchema,
  executePromotionsSchema,
  rejectPromotionExceptionSchema,
} from './schemas/promotion-input.schema.js';
import {
  promotionEvaluationQuerySchema,
  promotionExceptionQuerySchema,
  promotionQuerySchema,
} from './schemas/promotion-query.schema.js';
import {
  promotionEvaluationItemResponseSchema,
  promotionEvaluationListResponseSchema,
  promotionEvaluationRunResponseSchema,
  promotionExceptionItemResponseSchema,
  promotionExceptionListResponseSchema,
  promotionExecutionResponseSchema,
  promotionItemResponseSchema,
  promotionListResponseSchema,
} from './schemas/promotion-response.schema.js';
import { PromotionEvaluationsService } from './services/promotion-evaluations.service.js';
import { PromotionExceptionsService } from './services/promotion-exceptions.service.js';
import { PromotionExecutionService } from './services/promotion-execution.service.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
@ApiTags('Promotions')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@ConsolidatedRead('record')
@Controller()
export class PromotionsController {
  constructor(
    private readonly improvement: ImprovementService,
    private readonly evaluations: PromotionEvaluationsService,
    private readonly exceptions: PromotionExceptionsService,
    private readonly execution: PromotionExecutionService,
  ) {}

  @Post('promotion-evaluations')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PROMOTION_RUN)
  @ApiOperation({
    summary: 'Evaluate promotion rules for a closed period',
    description:
      'Evaluates active beneficiaries against grading model or global promotion rules for a closed period/IES and stores pre-execution classifications.',
  })
  @ApiOkResponse({
    description: 'Pre-execution promotion evaluations generated.',
    standardSchema: promotionEvaluationRunResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Academic period or IES not found, or outside user scope.',
  })
  @ApiConflictResponse({
    description: 'Academic period is not closed for the target IES.',
  })
  async evaluate(
    @Body({ schema: evaluatePromotionsSchema }) dto: EvaluatePromotionsDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionEvaluationRunResponseDto> {
    return PromotionMapper.toEvaluationRunResponse(
      await this.evaluations.evaluate(dto, user),
    );
  }

  @ConsolidatedRead()
  @Get('promotion-evaluations')
  @RequirePermission(
    Permission.PROMOTION_RUN,
    Permission.PROMOTION_APPROVE_EXCEPTION,
    Permission.REPORTS_VIEW,
  )
  @ApiOperation({
    summary: 'List promotion evaluations',
    description:
      'Returns paginated pre-execution promotion evaluations scoped to the caller.',
  })
  @ApiOkResponse({
    description: 'Paginated promotion evaluations.',
    standardSchema: promotionEvaluationListResponseSchema,
  })
  async findEvaluations(
    @Query({ schema: promotionEvaluationQuerySchema })
    query: PromotionEvaluationQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionEvaluationListResponseDto> {
    return PromotionMapper.toEvaluationPageResponse(
      await this.evaluations.findAll(query, user),
    );
  }

  @ConsolidatedRead('record')
  @Get('promotion-evaluations/:id')
  @RequirePermission(
    Permission.PROMOTION_RUN,
    Permission.PROMOTION_APPROVE_EXCEPTION,
    Permission.REPORTS_VIEW,
  )
  @ApiOperation({
    summary: 'Get a promotion evaluation detail',
    description:
      'Returns one pre-execution promotion evaluation with evaluated rules and academic context.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Promotion evaluation detail.',
    standardSchema: promotionEvaluationItemResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Promotion evaluation not found or outside scope.',
  })
  async findOneEvaluation(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionEvaluationItemResponseDto> {
    return PromotionMapper.toEvaluationResponse(
      await this.evaluations.findOne(id, user),
    );
  }

  @Patch('promotion-evaluations/:id/adjustment')
  @RequirePermission(Permission.PROMOTION_RUN)
  @ApiOperation({
    summary: 'Manually adjust a promotion evaluation classification',
    description:
      'Overrides the effective promotion classification before execution with a mandatory audited reason.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Promotion evaluation classification updated.',
    standardSchema: promotionEvaluationItemResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Promotion evaluation not found or outside scope.',
  })
  @ApiConflictResponse({
    description: 'Promotion has already been executed for this beneficiary.',
  })
  async adjustEvaluation(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: adjustPromotionEvaluationSchema })
    dto: AdjustPromotionEvaluationDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionEvaluationItemResponseDto> {
    return PromotionMapper.toEvaluationResponse(
      await this.evaluations.adjustManually(id, dto, user),
    );
  }

  @Post('promotion-exceptions')
  @RequirePermission(Permission.PROMOTION_RUN)
  @ApiOperation({
    summary: 'Request a promotion exception',
    description:
      'Submits an administrator review exception request for a beneficiary classified as NOT_ELIGIBLE or REQUIRES_DECISION.',
  })
  @ApiCreatedResponse({
    description: 'Promotion exception request created in PENDING status.',
    standardSchema: promotionExceptionItemResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Promotion evaluation not found or outside scope.',
  })
  @ApiConflictResponse({
    description:
      'Beneficiary already ELIGIBLE, already promoted, or an exception request already exists.',
  })
  async requestException(
    @Body({ schema: createPromotionExceptionSchema })
    dto: CreatePromotionExceptionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionExceptionItemResponseDto> {
    return PromotionMapper.toExceptionResponse(
      await this.exceptions.request(dto, user),
    );
  }

  @ConsolidatedRead()
  @Get('promotion-exceptions')
  @RequirePermission(
    Permission.PROMOTION_RUN,
    Permission.PROMOTION_APPROVE_EXCEPTION,
    Permission.REPORTS_VIEW,
  )
  @ApiOperation({
    summary: 'List promotion exception requests',
    description:
      'Returns paginated promotion exception requests within the caller scope.',
  })
  @ApiOkResponse({
    description: 'Paginated promotion exception requests.',
    standardSchema: promotionExceptionListResponseSchema,
  })
  async findExceptions(
    @Query({ schema: promotionExceptionQuerySchema })
    query: PromotionExceptionQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionExceptionListResponseDto> {
    return PromotionMapper.toExceptionPageResponse(
      await this.exceptions.findAll(query, user),
    );
  }

  @ConsolidatedRead('record')
  @Get('promotion-exceptions/:id')
  @RequirePermission(
    Permission.PROMOTION_RUN,
    Permission.PROMOTION_APPROVE_EXCEPTION,
    Permission.REPORTS_VIEW,
  )
  @ApiOperation({
    summary: 'Get a promotion exception request',
    description: 'Returns details of a single promotion exception request.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Promotion exception request detail.',
    standardSchema: promotionExceptionItemResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Promotion exception not found or outside scope.',
  })
  async findOneException(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionExceptionItemResponseDto> {
    return PromotionMapper.toExceptionResponse(
      await this.exceptions.findOne(id, user),
    );
  }

  @Post('promotion-exceptions/:id/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PROMOTION_APPROVE_EXCEPTION)
  @ApiOperation({
    summary: 'Approve a promotion exception request (ADMIN only)',
    description:
      'Approves a PENDING exception request so the beneficiary can be promoted as EXCEPTION_APPROVED.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Promotion exception request approved.',
    standardSchema: promotionExceptionItemResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Promotion exception not found or outside scope.',
  })
  @ApiConflictResponse({
    description: 'Exception is not PENDING or promotion was already executed.',
  })
  async approveException(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: approvePromotionExceptionSchema })
    dto: ApprovePromotionExceptionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionExceptionItemResponseDto> {
    return PromotionMapper.toExceptionResponse(
      await this.exceptions.approve(id, dto, user),
    );
  }

  @Post('promotion-exceptions/:id/reject')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PROMOTION_APPROVE_EXCEPTION)
  @ApiOperation({
    summary: 'Reject a promotion exception request (ADMIN only)',
    description:
      'Rejects a PENDING exception request with a mandatory documented reason.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Promotion exception request rejected.',
    standardSchema: promotionExceptionItemResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Promotion exception not found or outside scope.',
  })
  @ApiConflictResponse({
    description: 'Exception is not PENDING or promotion was already executed.',
  })
  async rejectException(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: rejectPromotionExceptionSchema })
    dto: RejectPromotionExceptionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionExceptionItemResponseDto> {
    return PromotionMapper.toExceptionResponse(
      await this.exceptions.reject(id, dto, user),
    );
  }

  @Post('promotions/execute')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PROMOTION_RUN)
  @ApiOperation({
    summary: 'Execute individual or bulk student promotion',
    description:
      'Applies promotion outcomes, advances beneficiary semesters or graduates final-semester beneficiaries, and creates next-period tracking records when an open writable target period exists.',
  })
  @ApiOkResponse({
    description: 'Promotion execution summary.',
    standardSchema: promotionExecutionResponseSchema,
  })
  @ApiNotFoundResponse({
    description:
      'Academic period, IES, or requested beneficiary not found within scope.',
  })
  @ApiConflictResponse({
    description:
      'Period is not closed, beneficiary lacks evaluation, REQUIRES_DECISION has no explicit decision, targetPeriodId is not OPEN, promotion was already executed, or the semester of a beneficiary changed after the evaluation (evaluate again).',
  })
  async executePromotions(
    @Body({ schema: executePromotionsSchema }) dto: ExecutePromotionsDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionExecutionResponseDto> {
    return PromotionMapper.toExecutionResponse(
      await this.execution.execute(dto, user),
    );
  }

  @ConsolidatedRead()
  @Get('promotions')
  @RequirePermission(
    Permission.PROMOTION_RUN,
    Permission.PROMOTION_APPROVE_EXCEPTION,
    Permission.REPORTS_VIEW,
  )
  @ApiOperation({
    summary: 'List executed promotions',
    description:
      'Returns paginated historical student promotion outcomes scoped to the caller.',
  })
  @ApiOkResponse({
    description: 'Paginated promotion history.',
    standardSchema: promotionListResponseSchema,
  })
  async findPromotions(
    @Query({ schema: promotionQuerySchema }) query: PromotionQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionListResponseDto> {
    return PromotionMapper.toPromotionPageResponse(
      await this.execution.findAll(query, user),
    );
  }

  @ConsolidatedRead('record')
  @Get('promotions/:id/improvement-plan')
  @RequirePermission(Permission.REPORTS_VIEW)
  @ApiOperation({
    summary: 'Read the improvement plan for a non-promotion',
    description: 'Returns the plan created when the promotion was not granted.',
  })
  @ApiOkResponse({
    description: 'Improvement plan',
    standardSchema: improvementSchema,
  })
  @ApiNotFoundResponse({ description: 'Plan not found or outside scope.' })
  async improvementPlan(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return improvementSchema.parse(await this.improvement.read(id, user));
  }

  @ConsolidatedRead('record')
  @Get('promotions/:id')
  @RequirePermission(
    Permission.PROMOTION_RUN,
    Permission.PROMOTION_APPROVE_EXCEPTION,
    Permission.REPORTS_VIEW,
  )
  @ApiOperation({
    summary: 'Get an executed promotion record',
    description:
      'Returns details of a single executed student promotion outcome.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Executed promotion detail.',
    standardSchema: promotionItemResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Promotion not found or outside scope.',
  })
  async findOnePromotion(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<PromotionItemResponseDto> {
    return PromotionMapper.toPromotionResponse(
      await this.execution.findOne(id, user),
    );
  }
}
