import {
  frequencySchema,
  frequencyResponseSchema,
  type FrequencyDto,
} from './schemas/frequency.schema.js';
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
import type { CorrectWellbeingIndicatorDto } from './dto/correct-wellbeing-indicator.dto.js';
import type { RegisterWellbeingIndicatorDto } from './dto/register-wellbeing-indicator.dto.js';
import type {
  WellbeingIndicatorPageResponseDto,
  WellbeingIndicatorResponseDto,
} from './dto/wellbeing-indicator-response.dto.js';
import type {
  WellbeingHistoryQueryDto,
  WellbeingRecordQueryDto,
} from './dto/wellbeing-query.dto.js';
import { WellbeingIndicatorMapper } from './mapper/wellbeing-indicator.mapper.js';
import {
  wellbeingIndicatorPageResponseSchema,
  wellbeingIndicatorResponseSchema,
} from './schemas/wellbeing-indicator-response.schema.js';
import {
  correctWellbeingIndicatorSchema,
  registerWellbeingIndicatorSchema,
  wellbeingHistoryQuerySchema,
  wellbeingRecordQuerySchema,
} from './schemas/wellbeing-indicator.schema.js';
import { WellbeingService } from './wellbeing.service.js';

const RECORD_ROUTE = 'tracking-records/:trackingRecordId/wellbeing-indicators';
const OUT_OF_SCOPE =
  'Tracking record or indicator not found, or outside the user scope.';
const NOT_WRITABLE =
  'The period is closed, the tracking record is not OPEN or CORRECTION_PENDING, the indicator is already registered, or it has no scale.';

import { ConsolidatedRead } from '../../common/decorators/consolidated-read.decorator.js';
@ApiTags('Wellbeing')
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Invalid input data.' })
@ConsolidatedRead('record')
@Controller()
export class WellbeingController {
  constructor(private readonly wellbeing: WellbeingService) {}

  @ConsolidatedRead('record')
  @Get('tracking-records/:trackingRecordId/wellbeing-frequency')
  @RequirePermission(Permission.WELLBEING_VIEW)
  @ApiOperation({
    summary: 'Get the wellbeing interval and current cycle',
    description: 'The interval is null until an administrator sets it.',
  })
  @ApiOkResponse({
    description: 'A null interval means one measurement per term.',
    standardSchema: frequencyResponseSchema,
  })
  async frequency(
    @Param('trackingRecordId', { schema: identifierSchema }) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.wellbeing.frequency(id, user);
  }
  @Patch('tracking-records/:trackingRecordId/wellbeing-frequency')
  @RequirePermission(Permission.IES_CONFIGURE)
  @ApiOperation({
    summary: 'Set the wellbeing interval before the first measurement',
    description:
      'Administrators specify one to twelve calendar months from the start of this term.',
  })
  @ApiOkResponse({
    description: 'Saved wellbeing interval.',
    standardSchema: frequencyResponseSchema,
  })
  @ApiConflictResponse({
    description: 'Measurements already exist or the record is locked.',
  })
  async configureFrequency(
    @Param('trackingRecordId', { schema: identifierSchema }) id: string,
    @Body({ schema: frequencySchema }) dto: FrequencyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.wellbeing.configureFrequency(id, dto, user);
  }

  @ConsolidatedRead('record')
  @Get(RECORD_ROUTE)
  @RequirePermission(Permission.WELLBEING_VIEW)
  @ApiOperation({
    summary: 'List the wellbeing indicators of a tracking record',
    description:
      'Indicators registered for the period of the record, ordered by dimension and indicator. An indicator that is missing has no information: it is not a low value.',
  })
  @ApiParam({ name: 'trackingRecordId', type: String })
  @ApiOkResponse({
    description: 'Paginated wellbeing indicators.',
    standardSchema: wellbeingIndicatorPageResponseSchema,
  })
  @ApiNotFoundResponse({ description: OUT_OF_SCOPE })
  async listForRecord(
    @Param('trackingRecordId', { schema: identifierSchema })
    trackingRecordId: string,
    @Query({ schema: wellbeingRecordQuerySchema })
    query: WellbeingRecordQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<WellbeingIndicatorPageResponseDto> {
    return WellbeingIndicatorMapper.toPageResponse(
      await this.wellbeing.listForRecord(trackingRecordId, query, user),
    );
  }

  @Post(RECORD_ROUTE)
  @RequirePermission(Permission.WELLBEING_RECORD)
  @ApiOperation({
    summary: 'Register a wellbeing indicator',
    description:
      'Registers one indicator of the catalog with its scale (LEVEL or NUMERIC) and an optional observation. Each indicator is registered once per tracking record; later changes use PATCH.',
  })
  @ApiParam({ name: 'trackingRecordId', type: String })
  @ApiCreatedResponse({
    description: 'Indicator registered.',
    standardSchema: wellbeingIndicatorResponseSchema,
  })
  @ApiNotFoundResponse({ description: OUT_OF_SCOPE })
  @ApiConflictResponse({ description: NOT_WRITABLE })
  async register(
    @Param('trackingRecordId', { schema: identifierSchema })
    trackingRecordId: string,
    @Body({ schema: registerWellbeingIndicatorSchema })
    dto: RegisterWellbeingIndicatorDto,
    @CurrentUser() user: AuthUser,
  ): Promise<WellbeingIndicatorResponseDto> {
    return WellbeingIndicatorMapper.toResponse(
      await this.wellbeing.register(trackingRecordId, dto, user),
    );
  }

  @ConsolidatedRead('record')
  @Get('tracking-records/:trackingRecordId/wellbeing-indicators/:indicatorId')
  @RequirePermission(Permission.WELLBEING_VIEW)
  @ApiOperation({
    summary: 'Get a wellbeing indicator of a tracking record',
    description:
      'Returns one indicator with its scale and observation. Rows registered before HU-12 come with scale null.',
  })
  @ApiParam({ name: 'trackingRecordId', type: String })
  @ApiParam({ name: 'indicatorId', type: String })
  @ApiOkResponse({
    description: 'Wellbeing indicator.',
    standardSchema: wellbeingIndicatorResponseSchema,
  })
  @ApiNotFoundResponse({ description: OUT_OF_SCOPE })
  async findOne(
    @Param('trackingRecordId', { schema: identifierSchema })
    trackingRecordId: string,
    @Param('indicatorId', { schema: identifierSchema }) indicatorId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<WellbeingIndicatorResponseDto> {
    return WellbeingIndicatorMapper.toResponse(
      await this.wellbeing.findOne(trackingRecordId, indicatorId, user),
    );
  }

  @Patch('tracking-records/:trackingRecordId/wellbeing-indicators/:indicatorId')
  @RequirePermission(Permission.WELLBEING_RECORD)
  @ApiOperation({
    summary: 'Correct a wellbeing indicator',
    description:
      'Changes the value (scale and value together) or the observation, with an optional reason for the audit log. The previous value stays in the audit log, without the observation.',
  })
  @ApiParam({ name: 'trackingRecordId', type: String })
  @ApiParam({ name: 'indicatorId', type: String })
  @ApiOkResponse({
    description: 'Indicator corrected.',
    standardSchema: wellbeingIndicatorResponseSchema,
  })
  @ApiNotFoundResponse({ description: OUT_OF_SCOPE })
  @ApiConflictResponse({ description: NOT_WRITABLE })
  async correct(
    @Param('trackingRecordId', { schema: identifierSchema })
    trackingRecordId: string,
    @Param('indicatorId', { schema: identifierSchema }) indicatorId: string,
    @Body({ schema: correctWellbeingIndicatorSchema })
    dto: CorrectWellbeingIndicatorDto,
    @CurrentUser() user: AuthUser,
  ): Promise<WellbeingIndicatorResponseDto> {
    return WellbeingIndicatorMapper.toResponse(
      await this.wellbeing.correct(trackingRecordId, indicatorId, dto, user),
    );
  }

  @ConsolidatedRead('record')
  @Get('beneficiaries/:beneficiaryId/wellbeing-indicators')
  @RequirePermission(Permission.WELLBEING_VIEW)
  @ApiOperation({
    summary: 'Wellbeing history of a beneficiary',
    description:
      'Indicators of every period of the beneficiary, newest registration first, filtered by period, dimension, indicator and registration date (America/Bogota).',
  })
  @ApiParam({ name: 'beneficiaryId', type: String })
  @ApiOkResponse({
    description: 'Paginated wellbeing history.',
    standardSchema: wellbeingIndicatorPageResponseSchema,
  })
  @ApiNotFoundResponse({
    description: 'Beneficiary not found or outside the user scope.',
  })
  async listHistory(
    @Param('beneficiaryId', { schema: identifierSchema }) beneficiaryId: string,
    @Query({ schema: wellbeingHistoryQuerySchema })
    query: WellbeingHistoryQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<WellbeingIndicatorPageResponseDto> {
    return WellbeingIndicatorMapper.toPageResponse(
      await this.wellbeing.listHistory(beneficiaryId, query, user),
    );
  }
}
