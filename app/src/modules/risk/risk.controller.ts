import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
} from '../../common/decorators/index.js';
import { Permission } from '../../common/enums/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type { RecalculateDto, RiskHistoryQuery } from './dto/risk.dto.js';
import { RiskMapper } from './mapper/risk.mapper.js';
import {
  currentRiskSchema,
  recalculateSchema,
  riskHistoryQuery,
  riskHistorySchema,
} from './schemas/risk-api.schema.js';
import { RiskService } from './services/risk.service.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
@ApiTags('Risk')
@ApiBearerAuth()
@ApiParam({ name: 'beneficiaryId', type: String })
@ApiBadRequestResponse({ description: 'Invalid risk request.' })
@ApiNotFoundResponse({
  description: 'Beneficiary or assessment not found in scope.',
})
@ConsolidatedRead('record')
@Controller('beneficiaries/:beneficiaryId/risk-assessments')
export class RiskController {
  constructor(private readonly risk: RiskService) {}

  @ConsolidatedRead('record')
  @Get()
  @RequirePermission(Permission.REPORTS_VIEW)
  @ApiOperation({
    summary: 'List risk assessment history',
    description:
      'Newest first, one row per dimension and calculation. Students only see their own summaries.',
  })
  @ApiOkResponse({
    description: 'Paginated assessment history.',
    standardSchema: riskHistorySchema,
  })
  async history(
    @Param('beneficiaryId', { schema: identifierSchema }) id: string,
    @Query({ schema: riskHistoryQuery }) query: RiskHistoryQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return RiskMapper.history(await this.risk.history(id, query, user), user);
  }

  @ConsolidatedRead('record')
  @Get(':periodId')
  @RequirePermission(Permission.REPORTS_VIEW)
  @ApiParam({ name: 'periodId', type: String })
  @ApiOperation({
    summary: 'Read the latest risk levels for a beneficiary and period',
    description:
      'Returns the latest result per dimension. Detailed inputs and rules are restricted to administrators.',
  })
  @ApiOkResponse({
    description: 'Latest available assessments.',
    standardSchema: currentRiskSchema,
  })
  async current(
    @Param('beneficiaryId', { schema: identifierSchema }) id: string,
    @Param('periodId', { schema: identifierSchema }) periodId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return RiskMapper.current(
      await this.risk.current(id, periodId, user),
      user,
    );
  }

  @Post(':periodId/recalculate')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.STUDENTS_MANAGE)
  @ApiParam({ name: 'periodId', type: String })
  @ApiOperation({
    summary: 'Recalculate risk for one beneficiary in an open period',
    description:
      'The administrator or an operator of the beneficiary’s institution must give an audit reason. Unchanged results reuse the existing history.',
  })
  @ApiOkResponse({
    description: 'Recalculated risk levels.',
    standardSchema: currentRiskSchema,
  })
  @ApiConflictResponse({
    description: 'The period is not open for this institution.',
  })
  async recalculate(
    @Param('beneficiaryId', { schema: identifierSchema }) id: string,
    @Param('periodId', { schema: identifierSchema }) periodId: string,
    @Body({ schema: recalculateSchema }) dto: RecalculateDto,
    @CurrentUser() user: AuthUser,
  ) {
    return RiskMapper.current(
      await this.risk.recalculate(id, periodId, dto.reason, user),
      user,
    );
  }
}
