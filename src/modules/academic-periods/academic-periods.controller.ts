import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Permission, RequirePermission, type AuthUser } from '../auth/index.js';
import { identifierSchema } from '../../common/schemas/text.schema.js';
import type {
  AcademicPeriod,
  PeriodIesConfig,
} from './academic-periods.types.js';
import type { ClosePeriodDto } from './dto/close-period.dto.js';
import type { CreatePeriodDto } from './dto/create-period.dto.js';
import type { ExtendDeadlineDto } from './dto/extend-deadline.dto.js';
import type { PeriodQueryDto } from './dto/period-query.dto.js';
import type { ReopenPeriodDto } from './dto/reopen-period.dto.js';
import type { UpdatePeriodDto } from './dto/update-period.dto.js';
import { closePeriodSchema } from './schemas/close-period.schema.js';
import { createPeriodSchema } from './schemas/create-period.schema.js';
import { extendDeadlineSchema } from './schemas/extend-deadline.schema.js';
import { periodQuerySchema } from './schemas/period-query.schema.js';
import {
  periodIesConfigResponseSchema,
  periodListResponseSchema,
  periodResponseSchema,
} from './schemas/period-response.schema.js';
import { reopenPeriodSchema } from './schemas/reopen-period.schema.js';
import { updatePeriodSchema } from './schemas/update-period.schema.js';
import { AcademicPeriodsService } from './services/academic-periods.service.js';
import { PeriodIesService } from './services/period-ies.service.js';
import { PeriodLifecycleService } from './services/period-lifecycle.service.js';

@ApiTags('Academic Periods')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@ApiForbiddenResponse({ description: 'The role lacks the permission.' })
@Controller('academic-periods')
export class AcademicPeriodsController {
  constructor(
    private readonly periods: AcademicPeriodsService,
    private readonly lifecycle: PeriodLifecycleService,
    private readonly periodIes: PeriodIesService,
  ) {}

  @Post()
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Create an academic period',
    description:
      'Creates the period as SCHEDULED with a unique code and consistent dates.',
  })
  @ApiCreatedResponse({
    description: 'Period created.',
    standardSchema: periodResponseSchema,
  })
  @ApiConflictResponse({ description: 'The code already exists.' })
  create(
    @Body({ schema: createPeriodSchema }) dto: CreatePeriodDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AcademicPeriod> {
    return this.periods.create(dto, user);
  }

  @Get()
  @Can.Anyone()
  @ApiOperation({
    summary: 'List academic periods',
    description: 'Filters by status or code, newest first.',
  })
  @ApiOkResponse({
    description: 'Periods found.',
    standardSchema: periodListResponseSchema,
  })
  findAll(
    @Query({ schema: periodQuerySchema }) query: PeriodQueryDto,
  ): Promise<AcademicPeriod[]> {
    return this.periods.findAll(query);
  }

  @Get(':id')
  @Can.Anyone()
  @ApiOperation({
    summary: 'Get an academic period',
    description: 'Returns the details of a period.',
  })
  @ApiOkResponse({
    description: 'Period details.',
    standardSchema: periodResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Period not found.' })
  findOne(
    @Param('id', { schema: identifierSchema }) id: string,
  ): Promise<AcademicPeriod> {
    return this.periods.findOne(id);
  }

  @Patch(':id')
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Update an academic period',
    description: 'The dates of a CLOSED period cannot be edited.',
  })
  @ApiOkResponse({
    description: 'Period updated.',
    standardSchema: periodResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Period not found.' })
  @ApiConflictResponse({ description: 'Duplicate code or CLOSED period.' })
  update(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: updatePeriodSchema }) dto: UpdatePeriodDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AcademicPeriod> {
    return this.periods.update(id, dto, user);
  }

  @Post(':id/open')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Open an academic period',
    description:
      'Moves the period from SCHEDULED to OPEN and notifies the other modules.',
  })
  @ApiOkResponse({
    description: 'Period opened.',
    standardSchema: periodResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Period not found.' })
  @ApiConflictResponse({ description: 'The period is not SCHEDULED.' })
  open(
    @Param('id', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<AcademicPeriod> {
    return this.lifecycle.open(id, user);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PERIOD_CLOSURE_APPROVE)
  @ApiOperation({
    summary: 'Close an academic period',
    description: 'Moves the period from OPEN to CLOSED for the whole platform.',
  })
  @ApiOkResponse({
    description: 'Period closed.',
    standardSchema: periodResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Period not found.' })
  @ApiConflictResponse({ description: 'The period is not OPEN.' })
  close(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: closePeriodSchema }) dto: ClosePeriodDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AcademicPeriod> {
    return this.lifecycle.close(id, dto, user);
  }

  @Post(':id/reopen')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.PERIOD_REOPEN)
  @ApiOperation({
    summary: 'Reopen an academic period',
    description:
      'Moves the period from CLOSED to OPEN with a mandatory reason.',
  })
  @ApiOkResponse({
    description: 'Period reopened.',
    standardSchema: periodResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Period not found.' })
  @ApiConflictResponse({ description: 'The period is not CLOSED.' })
  reopen(
    @Param('id', { schema: identifierSchema }) id: string,
    @Body({ schema: reopenPeriodSchema }) dto: ReopenPeriodDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AcademicPeriod> {
    return this.lifecycle.reopen(id, dto, user);
  }

  @Post(':periodId/ies/:iesId/extend-deadline')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Extend the grade deadline of an IES',
    description:
      'Requires a reason and a date after the current deadline of the IES.',
  })
  @ApiOkResponse({
    description: 'Deadline extended.',
    standardSchema: periodIesConfigResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Period or IES not found.' })
  @ApiConflictResponse({
    description: 'The period is closed, globally or for the IES.',
  })
  extendDeadline(
    @Param('periodId', { schema: identifierSchema }) periodId: string,
    @Param('iesId', { schema: identifierSchema }) iesId: string,
    @Body({ schema: extendDeadlineSchema }) dto: ExtendDeadlineDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PeriodIesConfig> {
    return this.periodIes.extendDeadline({ periodId, iesId }, dto, user);
  }

  @Post(':periodId/ies/:iesId/close')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(
    Permission.PERIOD_CLOSURE_APPROVE,
    Permission.PERIOD_CLOSURE_REQUEST,
  )
  @ApiOperation({
    summary: 'Close an academic period for an IES',
    description: 'An IES_OPERATOR can only close the period of its own IES.',
  })
  @ApiOkResponse({
    description: 'Period closed for the IES.',
    standardSchema: periodIesConfigResponseSchema,
  })
  @ApiNotFoundResponse({ description: 'Period or IES not found.' })
  @ApiConflictResponse({
    description: 'The period is not OPEN or the IES already closed it.',
  })
  closeForIes(
    @Param('periodId', { schema: identifierSchema }) periodId: string,
    @Param('iesId', { schema: identifierSchema }) iesId: string,
    @Body({ schema: closePeriodSchema }) dto: ClosePeriodDto,
    @CurrentUser() user: AuthUser,
  ): Promise<PeriodIesConfig> {
    return this.periodIes.close({ periodId, iesId }, dto, user);
  }
}
