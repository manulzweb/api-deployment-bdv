import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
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
import type { ConfigureRiskDto } from '../dto/risk.dto.js';
import {
  configureRiskSchema,
  policiesSchema,
  queuedSchema,
} from '../schemas/risk-api.schema.js';
import { RiskPolicyService } from '../services/risk-policy.service.js';

@ApiTags('Risk')
@ApiBearerAuth()
@ApiParam({
  name: 'scope',
  type: String,
  description: 'Use global or an institution ID.',
})
@ApiBadRequestResponse({ description: 'Invalid risk policy or scope.' })
@ApiNotFoundResponse({ description: 'Institution not found.' })
@Controller('risk-policies')
export class RiskPolicyController {
  constructor(private readonly policies: RiskPolicyService) {}

  @Get(':scope')
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Read baseline rules and configured risk policies',
    description:
      'For administrators. The local policy is null when the institution inherits the global policy. Version-specific grading rules are evaluated separately.',
  })
  @ApiOkResponse({
    description: 'Baseline, global and local risk settings.',
    standardSchema: policiesSchema,
  })
  async read(@Param('scope', { schema: identifierSchema }) scope: string) {
    return policiesSchema.parse(
      await this.policies.read(scope === 'global' ? null : scope),
    );
  }

  @Patch(':scope')
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Configure the global or institutional risk policy',
    description:
      'Replace the policy for this scope and enqueue open periods. Weights must sum to 100. Rules override all bands for each declared indicator.',
  })
  @ApiOkResponse({
    description: 'Number of recalculations queued.',
    standardSchema: queuedSchema,
  })
  @ApiConflictResponse({
    description:
      'The data of an institution in this scope is temporarily unavailable, so its risks cannot be queued. Nothing is saved.',
  })
  async configure(
    @Param('scope', { schema: identifierSchema }) scope: string,
    @Body({ schema: configureRiskSchema }) dto: ConfigureRiskDto,
    @CurrentUser() user: AuthUser,
  ) {
    return queuedSchema.parse(
      await this.policies.configure(
        scope === 'global' ? null : scope,
        dto.policy,
        dto.reason,
        user.id,
      ),
    );
  }
}
