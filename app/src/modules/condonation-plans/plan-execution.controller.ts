import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
import { Body, Controller, Param, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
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
import type { ExecutionResponseDto } from './dto/execution-response.dto.js';
import type { RecordExecutionDto } from './dto/record-execution.dto.js';
import { CondonationPlanMapper } from './mapper/condonation-plan.mapper.js';
import { executionResponseSchema } from './schemas/execution-response.schema.js';
import { recordExecutionSchema } from './schemas/record-execution.schema.js';
import { PlanExecutionsService } from './services/plan-executions.service.js';

/** Execution of an approved plan: the activities carried out (F9 step 6). */
@ApiTags('Condonation plans')
@ApiBearerAuth()
@ConsolidatedRead('record')
@Controller('condonation-plans')
export class PlanExecutionController {
  constructor(private readonly executions: PlanExecutionsService) {}

  @Post(':id/activities')
  @RequirePermission(Permission.PLAN_ACTIVITIES_RECORD)
  @ApiOperation({
    summary: 'Record an executed activity',
    description:
      'Records date, hours and description against a committed activity of an APPROVED or IN_PROGRESS plan. The first one moves the plan to IN_PROGRESS. Returns the consolidated hours.',
  })
  @ApiCreatedResponse({
    description: 'The execution and the plan progress after it.',
    standardSchema: executionResponseSchema,
  })
  @ApiNotFoundResponse({
    description:
      'The plan or the committed activity does not exist or is outside the user scope.',
  })
  @ApiConflictResponse({
    description: 'The plan is not APPROVED or IN_PROGRESS.',
  })
  async recordExecution(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: recordExecutionSchema }) dto: RecordExecutionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<ExecutionResponseDto> {
    return CondonationPlanMapper.toExecution(
      await this.executions.record(id, dto, user),
    );
  }
}
