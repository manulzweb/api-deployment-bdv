import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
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
import { Permission } from '../../common/enums/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type {
  SelfReportDetailResponseDto,
  SelfReportPageResponseDto,
  SelfReportResponseDto,
} from './dto/self-report-response.dto.js';
import type { SelfReportQueryDto } from './dto/self-report-query.dto.js';
import type { SubmitSelfReportDto } from './dto/submit-self-report.dto.js';
import { SelfReportMapper } from './mapper/self-report.mapper.js';
import { selfReportQuerySchema } from './schemas/self-report-query.schema.js';
import {
  selfReportDetailResponseSchema,
  selfReportPageResponseSchema,
  selfReportResponseSchema,
} from './schemas/self-report-response.schema.js';
import { submitSelfReportSchema } from './schemas/submit-self-report.schema.js';
import { SelfReportQueryService } from './services/self-report-query.service.js';
import { SelfReportsService } from './services/self-reports.service.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
/**
 * Self-reports of HU-14: the student submits, and users with
 * `reports:view` list and read them inside their scope. The 401, the 403
 * and the `ApiError` body of every 4xx come from openapi-errors.ts and
 * @RequirePermission, as for every other route.
 */
@ApiTags('Self-reports')
@ApiBearerAuth()
@ConsolidatedRead('record')
@Controller('self-reports')
export class SelfReportsController {
  constructor(
    private readonly selfReports: SelfReportsService,
    private readonly queries: SelfReportQueryService,
  ) {}

  @Post()
  @RequirePermission(Permission.SELF_REPORT_FILL)
  @ApiOperation({
    summary: 'Submit the self-report of the open window',
    description:
      'Answers the current form version (`formId`): one option per closed question, a text per open question, every visible required question. The student, IES, window, date and trend come from the server; the trend is the average of the scores of the scored answers, classified by the bands of the version. One submission per student, period and window; a stored self-report cannot be changed.',
  })
  @ApiCreatedResponse({
    description: 'Self-report stored.',
    standardSchema: selfReportResponseSchema,
  })
  @ApiBadRequestResponse({
    description: 'Invalid body or answers that do not fit the form.',
  })
  @ApiNotFoundResponse({
    description: 'The student record does not exist.',
  })
  @ApiConflictResponse({
    description:
      'Window closed, form changed or without an approved scoring, status not eligible, or already submitted.',
  })
  async submit(
    @Body({ schema: submitSelfReportSchema }) dto: SubmitSelfReportDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SelfReportResponseDto> {
    return SelfReportMapper.toResponse(
      await this.selfReports.submit(user, dto),
    );
  }

  @ConsolidatedRead()
  @Get()
  @RequirePermission(Permission.REPORTS_VIEW)
  @ApiOperation({
    summary: 'List self-reports',
    description:
      'Filters by start and end date, document, university and program inside the user scope, newest first. Rows carry no answers.',
  })
  @ApiOkResponse({
    description: 'One page of self-reports.',
    standardSchema: selfReportPageResponseSchema,
  })
  @ApiBadRequestResponse({
    description: 'Invalid filters.',
  })
  async findAll(
    @Query({ schema: selfReportQuerySchema }) query: SelfReportQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SelfReportPageResponseDto> {
    return SelfReportMapper.toPageResponse(
      await this.queries.findAll(query, user),
    );
  }

  @ConsolidatedRead('record')
  @Get(':id')
  @RequirePermission(Permission.REPORTS_VIEW)
  @ApiOperation({
    summary: 'Get a self-report',
    description:
      'Outside the user scope it answers 404. The administrator, and provisionally the student who answered, receive the form version answered (questions and options) and the answers; for everybody else `form` and `answers` are null. `legacyAnswers` marks a report of the old format, whose answers are not itemized.',
  })
  @ApiOkResponse({
    description: 'Self-report details.',
    standardSchema: selfReportDetailResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Not found or outside the scope.',
  })
  async findOne(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<SelfReportDetailResponseDto> {
    return SelfReportMapper.toDetailResponse(
      await this.queries.findOne(id, user),
    );
  }
}
