import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Can } from '@nestjs/authorization';
import { CurrentUser, type AuthUser } from '../../common/decorators/index.js';
import {
  dashboardAnalyticsSchema,
  dashboardQuerySchema,
  type DashboardQuery,
} from './dashboard.schema.js';
import { DashboardService } from './dashboard.service.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @ConsolidatedRead()
  @Get('analytics')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Dashboard analytics',
    description:
      'Aggregated beneficiaries, tracking, risk and condonation plan data, constrained by the authenticated user scope.',
  })
  @ApiQuery({ name: 'periodId', required: false, type: String })
  @ApiQuery({ name: 'iesId', required: false, type: String })
  @ApiQuery({ name: 'programId', required: false, type: String })
  @ApiQuery({ name: 'cohortYear', required: false, type: Number })
  @ApiQuery({
    name: 'sex',
    required: false,
    enum: ['FEMALE', 'MALE', 'OTHER', 'NOT_REPORTED'],
  })
  @ApiOkResponse({
    description: 'Dashboard aggregates for the selected filters.',
    standardSchema: dashboardAnalyticsSchema,
  })
  getAnalytics(
    @Query({ schema: dashboardQuerySchema }) query: DashboardQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dashboard
      .analytics(query, user)
      .then((result) => dashboardAnalyticsSchema.parse(result));
  }
}
