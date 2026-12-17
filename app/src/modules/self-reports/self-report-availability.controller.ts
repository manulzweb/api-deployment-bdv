import { Controller, Get } from '@nestjs/common';
import {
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
import type { SelfReportAvailabilityResponseDto } from './dto/self-report-response.dto.js';
import { SelfReportMapper } from './mapper/self-report.mapper.js';
import { selfReportAvailabilityResponseSchema } from './schemas/self-report-response.schema.js';
import { SelfReportsService } from './services/self-reports.service.js';

/**
 * The availability of the student of the session: a singleton resource, like
 * `/auth/me`, because it always belongs to that student. Under
 * `/self-reports` its name would read as an id (AGENTS.md, section 5).
 */
@ApiTags('Self-reports')
@ApiBearerAuth()
@Controller('self-report-availability')
export class SelfReportAvailabilityController {
  constructor(private readonly selfReports: SelfReportsService) {}

  @Get()
  @RequirePermission(Permission.SELF_REPORT_FILL)
  @ApiOperation({
    summary: 'Check whether the student may answer now',
    description:
      'Uses the open window of the OPEN periods. AVAILABLE carries the form to answer (questions and options, without scores). ALREADY_SUBMITTED carries the result of the window. FORM_NOT_READY means no current form version has an approved scoring.',
  })
  @ApiOkResponse({
    description: 'Availability of the self-report.',
    standardSchema: selfReportAvailabilityResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'The student record does not exist.' })
  @ApiConflictResponse({
    description: 'The calendar opens several windows or an unnamed one.',
  })
  async availability(
    @CurrentUser() user: AuthUser,
  ): Promise<SelfReportAvailabilityResponseDto> {
    return SelfReportMapper.toAvailabilityResponse(
      await this.selfReports.availability(user),
    );
  }
}
