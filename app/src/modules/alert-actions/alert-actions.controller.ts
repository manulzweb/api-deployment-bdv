import {
  Body,
  Controller,
  Get,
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
import { AlertActionsService } from './alert-actions.service.js';
import type {
  AlertActionBoardQuery,
  AlertActionsQuery,
  CreateAlertActionDto,
  UpdateAlertActionDto,
} from './dto/alert-action.dto.js';
import { AlertActionMapper } from './mapper/alert-action.mapper.js';
import {
  alertActionBoardQuerySchema,
  alertActionPageSchema,
  alertActionSchema,
  alertActionsQuerySchema,
  createAlertActionSchema,
  updateAlertActionSchema,
} from './schemas/alert-action.schema.js';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
@ApiTags('Alert actions')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid request.' })
@ApiNotFoundResponse({ description: 'Record not found in scope.' })
@ConsolidatedRead('record')
@Controller()
export class AlertActionsController {
  constructor(private readonly actions: AlertActionsService) {}

  @ConsolidatedRead('record')
  @Get('alerts/:id/actions')
  @RequirePermission(Permission.STUDENTS_VIEW)
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({
    summary: 'List the follow-up actions of an alert',
    description: 'Oldest first.',
  })
  @ApiOkResponse({
    description: 'Paginated actions.',
    standardSchema: alertActionPageSchema,
  })
  async findByAlert(
    @Param('id', { schema: identifierSchema }) id: string,
    @Query({ schema: alertActionsQuerySchema }) query: AlertActionsQuery,
    @CurrentUser() user: AuthUser,
  ) {
    const page = await this.actions.findByAlert(id, query, user);
    return {
      ...page,
      data: page.data.map((a) => AlertActionMapper.toResponse(a)),
    };
  }

  @Post('alerts/:id/actions')
  @RequirePermission(Permission.STUDENTS_MANAGE)
  @ApiParam({ name: 'id', type: String })
  @ApiOperation({
    summary: 'Add a follow-up action to an open alert',
    description: 'The assignee must be an admin or an operator of the IES.',
  })
  @ApiConflictResponse({ description: 'The alert is already closed.' })
  @ApiCreatedResponse({
    description: 'Created action.',
    standardSchema: alertActionSchema,
  })
  async create(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: createAlertActionSchema }) body: CreateAlertActionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return AlertActionMapper.toResponse(
      await this.actions.create(id, body, user),
    );
  }

  @Patch('alerts/:id/actions/:actionId')
  @RequirePermission(Permission.STUDENTS_MANAGE)
  @ApiParam({ name: 'id', type: String })
  @ApiParam({ name: 'actionId', type: String })
  @ApiOperation({
    summary: 'Update a follow-up action',
    description: 'Status CLOSED completes it; OPEN reopens it.',
  })
  @ApiOkResponse({
    description: 'Updated action.',
    standardSchema: alertActionSchema,
  })
  async update(
    @Param('id', { schema: identifierSchema }) alertId: string,
    @Param('actionId', { schema: identifierSchema }) actionId: string,
    @Body({ schema: updateAlertActionSchema }) body: UpdateAlertActionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return AlertActionMapper.toResponse(
      await this.actions.update({ alertId, actionId }, body, user),
    );
  }

  @ConsolidatedRead()
  @Get('alert-actions')
  @RequirePermission(Permission.STUDENTS_VIEW)
  @ApiOperation({
    summary: 'Follow-up board of alert actions',
    description:
      'Closest due date first; open actions by default. IES operators only see their institution.',
  })
  @ApiOkResponse({
    description: 'Paginated actions.',
    standardSchema: alertActionPageSchema,
  })
  async board(
    @Query({ schema: alertActionBoardQuerySchema })
    query: AlertActionBoardQuery,
    @CurrentUser() user: AuthUser,
  ) {
    const page = await this.actions.board(query, user);
    return {
      ...page,
      data: page.data.map((a) => AlertActionMapper.toResponse(a)),
    };
  }
}
