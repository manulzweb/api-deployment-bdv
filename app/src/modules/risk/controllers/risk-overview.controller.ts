import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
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
} from '../../../common/decorators/index.js';
import { Permission } from '../../../common/enums/index.js';
import { identifierSchema } from '../../../common/schemas/text.schema.js';
import type {
  AlertHistoryQuery,
  AlertsQuery,
  CloseAlertDto,
  StudentRiskQuery,
} from '../dto/risk-overview.dto.js';
import {
  alertHistoryPageSchema,
  alertHistoryQuerySchema,
  alertPageSchema,
  alertSchema,
  alertsQuerySchema,
  closeAlertSchema,
  studentRiskPageSchema,
  studentRiskQuerySchema,
} from '../schemas/risk-overview.schema.js';
import { RiskOverviewService } from '../services/risk-overview.service.js';
import type { AlertSummary } from '../risk-overview.types.js';

const toAlert = (alert: AlertSummary) => ({
  ...alert,
  createdAt: alert.createdAt.toISOString(),
  closedAt: alert.closedAt?.toISOString() ?? null,
});

import { ConsolidatedRead } from '../../../common/decorators/consolidated-read.decorator.js';
@ApiTags('Risk')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid request.' })
@ApiNotFoundResponse({ description: 'Record not found in scope.' })
@Controller()
export class RiskOverviewController {
  constructor(private readonly overview: RiskOverviewService) {}

  @ConsolidatedRead()
  @Get('alerts')
  @RequirePermission(Permission.STUDENTS_VIEW)
  @ApiOperation({
    summary: 'List alerts',
    description:
      'Oldest first; open alerts by default. IES operators only see their institution.',
  })
  @ApiOkResponse({
    description: 'Paginated alerts.',
    standardSchema: alertPageSchema,
  })
  async alerts(
    @Query({ schema: alertsQuerySchema }) query: AlertsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    const page = await this.overview.alerts(query, user);
    return { ...page, data: page.data.map(toAlert) };
  }

  @ConsolidatedRead('record')
  @Get('alerts/:id/history')
  @RequirePermission(Permission.STUDENTS_VIEW)
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({
    summary: 'List the changes of an alert',
    description:
      'Oldest first. IES operators only see alerts of their institution.',
  })
  @ApiOkResponse({
    description: 'Paginated alert history.',
    standardSchema: alertHistoryPageSchema,
  })
  async history(
    @Param('id', { schema: identifierSchema }) id: string,
    @Query({ schema: alertHistoryQuerySchema }) query: AlertHistoryQuery,
    @CurrentUser() user: AuthUser,
  ) {
    const page = await this.overview.history(id, query, user);
    return {
      ...page,
      data: page.data.map((entry) => ({
        ...entry,
        createdAt: entry.createdAt.toISOString(),
      })),
    };
  }

  @Post('alerts/:id/close')
  @HttpCode(200)
  @RequirePermission(Permission.STUDENTS_MANAGE)
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({
    summary: 'Close an alert',
    description: 'The reason documents the action taken.',
  })
  @ApiConflictResponse({ description: 'The alert is already closed.' })
  @ApiOkResponse({ description: 'Closed alert.', standardSchema: alertSchema })
  async close(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: closeAlertSchema }) body: CloseAlertDto,
    @CurrentUser() user: AuthUser,
  ) {
    return toAlert(await this.overview.close(id, body.reason, user));
  }

  @ConsolidatedRead()
  @Get('dashboard/students')
  @RequirePermission(Permission.STUDENTS_VIEW)
  @ApiOperation({
    summary: 'List active students with their risk traffic light',
    description:
      'Highest overall risk first. IES operators only see their institution.',
  })
  @ApiOkResponse({
    description: 'Paginated students.',
    standardSchema: studentRiskPageSchema,
  })
  students(
    @Query({ schema: studentRiskQuerySchema }) query: StudentRiskQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.overview.students(query, user);
  }
}
