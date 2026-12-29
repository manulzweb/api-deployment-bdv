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
import type { CorrectCutoffGradeDto } from './dto/correct-cutoff-grade.dto.js';
import type { CreateTrackingRecordDto } from './dto/create-tracking-record.dto.js';
import type { ReturnTrackingRecordDto } from './dto/return-tracking-record.dto.js';
import type { TrackingConsolidatedQueryDto } from './dto/tracking-consolidated-query.dto.js';
import type {
  ConsolidatedTrackingListResponseDto,
  CutoffGradeHistoryResponseDto,
  TrackingMutationResponseDto,
  TrackingRecordDetailResponseDto,
} from './dto/tracking-record-response.dto.js';
import type { UpdateTrackingMetricsDto } from './dto/update-tracking-metrics.dto.js';
import type { UpsertCutoffGradeDto } from './dto/upsert-cutoff-grade.dto.js';
import { TrackingRecordMapper } from './mapper/tracking-record.mapper.js';
import { correctCutoffGradeSchema } from './schemas/correct-cutoff-grade.schema.js';
import { createTrackingRecordSchema } from './schemas/create-tracking-record.schema.js';
import { returnTrackingRecordSchema } from './schemas/return-tracking-record.schema.js';
import { trackingConsolidatedQuerySchema } from './schemas/tracking-consolidated-query.schema.js';
import {
  consolidatedTrackingListResponseSchema,
  cutoffGradeHistoryResponseSchema,
  trackingMutationResponseSchema,
  trackingRecordDetailResponseSchema,
} from './schemas/tracking-record-response.schema.js';
import { updateTrackingMetricsSchema } from './schemas/update-tracking-metrics.schema.js';
import { upsertCutoffGradeSchema } from './schemas/upsert-cutoff-grade.schema.js';
import { TrackingConsolidatedService } from './services/tracking-consolidated.service.js';
import { TrackingCutoffGradesService } from './services/tracking-cutoff-grades.service.js';
import { TrackingMetricsService } from './services/tracking-metrics.service.js';
import { TrackingRecordsService } from './services/tracking-records.service.js';
import { TrackingWorkflowService } from './services/tracking-workflow.service.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
@ApiTags('Academic Tracking')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@ConsolidatedRead('record')
@Controller()
export class AcademicTrackingController {
  constructor(
    private readonly records: TrackingRecordsService,
    private readonly cutoffs: TrackingCutoffGradesService,
    private readonly metrics: TrackingMetricsService,
    private readonly workflow: TrackingWorkflowService,
    private readonly consolidated: TrackingConsolidatedService,
  ) {}

  @ConsolidatedRead()
  @Get('tracking-records')
  @RequirePermission(
    Permission.TRACKING_RECORD_CREATE,
    Permission.TRACKING_RECORD_REVIEW,
    Permission.REPORTS_VIEW,
  )
  @ApiOperation({
    summary: 'List consolidated tracking records',
    description:
      'Returns one consolidated row per beneficiary and academic period within the user scope.',
  })
  @ApiOkResponse({
    description: 'Paginated consolidated tracking records.',
    standardSchema: consolidatedTrackingListResponseSchema,
  })
  async findAll(
    @Query({ schema: trackingConsolidatedQuerySchema })
    query: TrackingConsolidatedQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ConsolidatedTrackingListResponseDto> {
    return TrackingRecordMapper.toConsolidatedPageResponse(
      await this.consolidated.findAll(query, user),
      user,
    );
  }

  @Post('tracking-records')
  @RequirePermission(Permission.TRACKING_RECORD_CREATE)
  @ApiOperation({
    summary: 'Create a tracking record',
    description:
      'Opens a tracking record for an ACTIVE beneficiary in an open period, inheriting the effective grading model version.',
  })
  @ApiCreatedResponse({
    description: 'Tracking record created.',
    standardSchema: trackingRecordDetailResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Beneficiary or period not found, or outside scope.',
  })
  @ApiConflictResponse({
    description:
      'Tracking record already exists, period is closed, or no grading model is assigned.',
  })
  async create(
    @Body({ schema: createTrackingRecordSchema }) dto: CreateTrackingRecordDto,
    @CurrentUser() user: AuthUser,
  ): Promise<TrackingRecordDetailResponseDto> {
    return TrackingRecordMapper.toDetailResponse(
      await this.records.create(dto, user),
    );
  }

  @ConsolidatedRead('record')
  @Get('tracking-records/:id')
  @RequirePermission(
    Permission.TRACKING_RECORD_CREATE,
    Permission.TRACKING_RECORD_REVIEW,
    Permission.REPORTS_VIEW,
  )
  @ApiOperation({
    summary: 'Get a tracking record by id',
    description:
      'Returns the tracking record with its grading model structure, cutoff grades and English record.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Tracking record details.',
    standardSchema: trackingRecordDetailResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Tracking record not found or outside the user scope.',
  })
  async findOne(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<TrackingRecordDetailResponseDto> {
    return TrackingRecordMapper.toDetailResponse(
      await this.records.findOne(id, user),
      user,
    );
  }

  @ConsolidatedRead('record')
  @Get('beneficiaries/:beneficiaryId/tracking-records/:periodId')
  @RequirePermission(
    Permission.TRACKING_RECORD_CREATE,
    Permission.TRACKING_RECORD_REVIEW,
    Permission.REPORTS_VIEW,
  )
  @ApiOperation({
    summary: 'Get the tracking record of a beneficiary in a period',
    description:
      'Returns the tracking record. It never creates one: open it with POST /tracking-records.',
  })
  @ApiParam({ name: 'beneficiaryId', type: String })
  @ApiParam({ name: 'periodId', type: String })
  @ApiOkResponse({
    description: 'Tracking record details.',
    standardSchema: trackingRecordDetailResponseSchema,
  })
  @ApiNotFoundResponse({
    description:
      'Beneficiary, period or tracking record not found, or outside the user scope.',
  })
  async findForPeriod(
    @Param('beneficiaryId', { schema: identifierSchema }) beneficiaryId: string,
    @Param('periodId', { schema: identifierSchema }) periodId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<TrackingRecordDetailResponseDto> {
    return TrackingRecordMapper.toDetailResponse(
      await this.records.findForPeriod(beneficiaryId, periodId, user),
      user,
    );
  }

  @Post('tracking-records/:id/cutoff-grades')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.TRACKING_RECORD_CREATE)
  @ApiOperation({
    summary: 'Register or update a cutoff grade',
    description:
      'Saves a cutoff grade as DRAFT or SUBMITTED, recalculates period grades and academic status, and returns non-blocking quality warnings.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Cutoff grade saved and tracking record recalculated.',
    standardSchema: trackingMutationResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Tracking record not found or outside scope.',
  })
  @ApiConflictResponse({
    description:
      'Period or tracking record is locked, cutoff already SUBMITTED, cutoff skipped, or non-increasing progressPct.',
  })
  async upsertCutoffGrade(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: upsertCutoffGradeSchema }) dto: UpsertCutoffGradeDto,
    @CurrentUser() user: AuthUser,
  ): Promise<TrackingMutationResponseDto> {
    return TrackingRecordMapper.toMutationResponse(
      await this.cutoffs.upsertCutoffGrade(id, dto, user),
    );
  }

  @Patch('tracking-records/:id/cutoff-grades/:cutoffId')
  @RequirePermission(Permission.TRACKING_RECORD_CREATE)
  @ApiOperation({
    summary: 'Correct a submitted cutoff grade',
    description:
      'Reopens a SUBMITTED cutoff grade with a mandatory reason, stores new values, audits the change and recalculates grades.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiParam({ name: 'cutoffId', type: String })
  @ApiOkResponse({
    description: 'Cutoff grade corrected and tracking record recalculated.',
    standardSchema: trackingMutationResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Tracking record or cutoff grade not found, or outside scope.',
  })
  @ApiConflictResponse({
    description:
      'Period or record locked, cutoff is not SUBMITTED, or correction reason unchanged.',
  })
  async correctCutoffGrade(
    @Param('id', { schema: identifierSchema }) id: string,
    @Param('cutoffId', { schema: identifierSchema }) cutoffId: string,
    @Body({ schema: correctCutoffGradeSchema }) dto: CorrectCutoffGradeDto,
    @CurrentUser() user: AuthUser,
  ): Promise<TrackingMutationResponseDto> {
    return TrackingRecordMapper.toMutationResponse(
      await this.cutoffs.correctCutoffGrade(id, cutoffId, dto, user),
    );
  }

  @ConsolidatedRead('record')
  @Get('tracking-records/:id/cutoff-grades/:cutoffId/history')
  @RequirePermission(
    Permission.TRACKING_RECORD_CREATE,
    Permission.TRACKING_RECORD_REVIEW,
    Permission.REPORTS_VIEW,
  )
  @ApiOperation({
    summary: 'Get audit history for a cutoff grade',
    description:
      'Returns the chronological creation and correction history for a cutoff grade, including user, timestamp, reason and previous values.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiParam({ name: 'cutoffId', type: String })
  @ApiOkResponse({
    description: 'Chronological cutoff grade history.',
    standardSchema: cutoffGradeHistoryResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Tracking record or cutoff grade not found, or outside scope.',
  })
  async getCutoffHistory(
    @Param('id', { schema: identifierSchema }) id: string,
    @Param('cutoffId', { schema: identifierSchema }) cutoffId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<CutoffGradeHistoryResponseDto> {
    return TrackingRecordMapper.toCutoffHistoryResponse(
      cutoffId,
      await this.records.getCutoffHistory(id, cutoffId, user),
    );
  }

  @Patch('tracking-records/:id/metrics')
  @RequirePermission(Permission.TRACKING_RECORD_CREATE)
  @ApiOperation({
    summary: 'Update tracking metrics and conditional English record',
    description:
      'Updates attendance, failed subjects, merits, observations, recommendations and extracurricular English data.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Metrics updated and academic status recalculated.',
    standardSchema: trackingMutationResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Tracking record not found or outside scope.',
  })
  @ApiConflictResponse({
    description: 'Period or tracking record is locked.',
  })
  async updateMetrics(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updateTrackingMetricsSchema })
    dto: UpdateTrackingMetricsDto,
    @CurrentUser() user: AuthUser,
  ): Promise<TrackingMutationResponseDto> {
    return TrackingRecordMapper.toMutationResponse(
      await this.metrics.updateMetrics(id, dto, user),
    );
  }

  @Post('tracking-records/:id/request-closure')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.TRACKING_RECORD_CREATE)
  @ApiOperation({
    summary: 'Request closure of a tracking record',
    description:
      'Submits an OPEN or CORRECTION_PENDING tracking record for review once all required cutoffs are submitted.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Tracking record moved to CLOSURE_REQUESTED.',
    standardSchema: trackingRecordDetailResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Tracking record not found or outside scope.',
  })
  @ApiConflictResponse({
    description:
      'Invalid state transition, period closed, pending cutoffs, or pending extracurricular English.',
  })
  async requestClosure(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<TrackingRecordDetailResponseDto> {
    return TrackingRecordMapper.toDetailResponse(
      await this.workflow.requestClosure(id, user),
    );
  }

  @Post('tracking-records/:id/close')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.TRACKING_RECORD_REVIEW)
  @ApiOperation({
    summary: 'Approve and close a tracking record',
    description:
      'Moves a CLOSURE_REQUESTED tracking record to CLOSED and locks further edits.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Tracking record closed.',
    standardSchema: trackingRecordDetailResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Tracking record not found or outside scope.',
  })
  @ApiConflictResponse({
    description:
      'Invalid state transition, period closed, pending cutoffs, or pending extracurricular English.',
  })
  async close(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<TrackingRecordDetailResponseDto> {
    return TrackingRecordMapper.toDetailResponse(
      await this.workflow.close(id, user),
    );
  }

  @Post('tracking-records/:id/return-for-correction')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.TRACKING_RECORD_REVIEW)
  @ApiOperation({
    summary: 'Return a tracking record for correction',
    description:
      'Moves a CLOSURE_REQUESTED or CLOSED tracking record to CORRECTION_PENDING with a mandatory reason.',
  })
  @ApiParam({ name: 'id', type: String })
  @ApiOkResponse({
    description: 'Tracking record returned for correction.',
    standardSchema: trackingRecordDetailResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Tracking record not found or outside scope.',
  })
  @ApiConflictResponse({
    description: 'Invalid state transition or academic period closed.',
  })
  async returnForCorrection(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: returnTrackingRecordSchema }) dto: ReturnTrackingRecordDto,
    @CurrentUser() user: AuthUser,
  ): Promise<TrackingRecordDetailResponseDto> {
    return TrackingRecordMapper.toDetailResponse(
      await this.workflow.returnForCorrection(id, dto, user),
    );
  }
}
