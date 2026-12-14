import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  CurrentUser,
  RequirePermission,
  type AuthUser,
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type {
  SelfReportAvailabilityResponseDto,
  SelfReportFormResponseDto,
  SelfReportPageResponseDto,
  SelfReportResponseDto,
} from './dto/self-report-response.dto.js';
import type { SelfReportQueryDto } from './dto/self-report-query.dto.js';
import type { SubmitSelfReportDto } from './dto/submit-self-report.dto.js';
import { SelfReportMapper } from './mapper/self-report.mapper.js';
import {
  conflictErrorSchema,
  forbiddenErrorSchema,
  notFoundErrorSchema,
  notImplementedErrorSchema,
  unauthorizedErrorSchema,
  validationErrorSchema,
} from './schemas/self-report-error.schema.js';
import { selfReportQuerySchema } from './schemas/self-report-query.schema.js';
import {
  selfReportAvailabilityResponseSchema,
  selfReportFormResponseSchema,
  selfReportPageResponseSchema,
  selfReportResponseSchema,
} from './schemas/self-report-response.schema.js';
import { submitSelfReportSchema } from './schemas/submit-self-report.schema.js';
import { SelfReportQueryService } from './services/self-report-query.service.js';
import { SelfReportsService } from './services/self-reports.service.js';

/**
 * PROPOSED routes of HU-14, not approved yet: SelfReportsModule does not
 * register this controller, so the application does not serve them.
 */
@ApiTags('Self-reports')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'Missing or invalid token.',
  standardSchema: unauthorizedErrorSchema,
})
@ApiForbiddenResponse({
  description: 'The role lacks the permission.',
  standardSchema: forbiddenErrorSchema,
})
@ApiResponse({
  status: 501,
  description:
    'Self-report persistence, the beneficiary lookup or the trend formula is not available yet.',
  standardSchema: notImplementedErrorSchema,
})
@Controller('self-reports')
export class SelfReportsController {
  constructor(
    private readonly selfReports: SelfReportsService,
    private readonly queries: SelfReportQueryService,
  ) {}

  @Get('availability')
  @RequirePermission(Permission.SELF_REPORT_FILL)
  @ApiOperation({
    summary: 'Check whether the student may answer now',
    description:
      'Uses the open window of the OPEN periods. When the student already answered it, returns the result.',
  })
  @ApiOkResponse({
    description: 'Availability of the self-report.',
    standardSchema: selfReportAvailabilityResponseSchema,
  })
  @ApiConflictResponse({
    description: 'The calendar opens several windows or an unnamed one.',
    standardSchema: conflictErrorSchema,
  })
  async availability(
    @CurrentUser() user: AuthUser,
  ): Promise<SelfReportAvailabilityResponseDto> {
    return SelfReportMapper.toAvailabilityResponse(
      await this.selfReports.availability(user),
    );
  }

  @Get('form')
  @RequirePermission(Permission.SELF_REPORT_FILL)
  @ApiOperation({
    summary: 'Get the form to answer',
    description:
      'Only while a window is open. Returns the single active version.',
  })
  @ApiOkResponse({
    description: 'Form version and open window.',
    standardSchema: selfReportFormResponseSchema,
  })
  @ApiConflictResponse({
    description: 'No window is open, or no single active form exists.',
    standardSchema: conflictErrorSchema,
  })
  async form(
    @CurrentUser() user: AuthUser,
  ): Promise<SelfReportFormResponseDto> {
    const { form, window } = await this.selfReports.currentForm(user);
    return SelfReportMapper.toFormResponse(form, window);
  }

  @Post()
  @RequirePermission(Permission.SELF_REPORT_FILL)
  @ApiOperation({
    summary: 'Submit the self-report of the open window',
    description:
      'The student, IES, window, date and trend come from the server. One submission per student, period and window.',
  })
  @ApiCreatedResponse({
    description: 'Self-report stored.',
    standardSchema: selfReportResponseSchema,
  })
  @ApiBadRequestResponse({
    description: 'Invalid body or answers that do not fit the form.',
    standardSchema: validationErrorSchema,
  })
  @ApiNotFoundResponse({
    description: 'The student record does not exist.',
    standardSchema: notFoundErrorSchema,
  })
  @ApiConflictResponse({
    description:
      'Window closed, form changed, status not eligible or already submitted.',
    standardSchema: conflictErrorSchema,
  })
  async submit(
    @Body({ schema: submitSelfReportSchema }) dto: SubmitSelfReportDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SelfReportResponseDto> {
    return SelfReportMapper.toResponse(
      await this.selfReports.submit(user, dto),
    );
  }

  @Get()
  @RequirePermission(Permission.REPORTS_VIEW)
  @ApiOperation({
    summary: 'List self-reports',
    description:
      'Filters by date, document, IES and program inside the user scope. Rows carry no answers.',
  })
  @ApiOkResponse({
    description: 'One page of self-reports.',
    standardSchema: selfReportPageResponseSchema,
  })
  @ApiBadRequestResponse({
    description: 'Invalid filters.',
    standardSchema: validationErrorSchema,
  })
  async findAll(
    @Query({ schema: selfReportQuerySchema }) query: SelfReportQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SelfReportPageResponseDto> {
    return SelfReportMapper.toPageResponse(
      await this.queries.findAll(query, user),
    );
  }

  @Get(':id')
  @RequirePermission(Permission.REPORTS_VIEW)
  @ApiOperation({
    summary: 'Get a self-report',
    description:
      'Outside the user scope it answers 404. Provisionally, only the student who answered receives the answers; for everybody else `answers` is null.',
  })
  @ApiOkResponse({
    description: 'Self-report details.',
    standardSchema: selfReportResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Not found or outside the scope.',
    standardSchema: notFoundErrorSchema,
  })
  async findOne(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<SelfReportResponseDto> {
    return SelfReportMapper.toResponse(await this.queries.findOne(id, user));
  }
}
