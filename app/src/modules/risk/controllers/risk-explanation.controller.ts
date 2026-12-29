import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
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
import type { ExplanationQuery } from '../dto/risk.dto.js';
import { RiskExplanationMapper } from '../mapper/risk-explanation.mapper.js';
import {
  explanationQuery,
  explanationSchema,
} from '../schemas/risk-api.schema.js';
import { RiskService } from '../services/risk.service.js';

import { ConsolidatedRead } from '../../../common/decorators/consolidated-read.decorator.js';
@ApiTags('Risk')
@ApiBearerAuth()
@ApiParam({ name: 'beneficiaryId', type: String })
@ApiBadRequestResponse({ description: 'Invalid risk request.' })
@ApiNotFoundResponse({
  description: 'Beneficiary or assessment not found in scope.',
})
@Controller('beneficiaries/:beneficiaryId/risk-explanations')
export class RiskExplanationController {
  constructor(private readonly risk: RiskService) {}

  @ConsolidatedRead('record')
  @Get()
  @RequirePermission(Permission.STUDENTS_VIEW)
  @ApiOperation({
    summary: 'Explain the latest risk levels of a period',
    description:
      'Indicators, the threshold each one met, how dimensions add up and the critical observations.',
  })
  @ApiOkResponse({
    description: 'Explanation of the latest assessment.',
    standardSchema: explanationSchema,
  })
  async explain(
    @Param('beneficiaryId', { schema: identifierSchema }) id: string,
    @Query({ schema: explanationQuery }) { periodId }: ExplanationQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return RiskExplanationMapper.toResponse(
      await this.risk.current(id, periodId, user),
      user,
    );
  }
}
