import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { RequirePermission } from '../../common/decorators/index.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { Permission } from '../../common/enums/index.js';
import { paginationSchema } from '../../common/schemas/pagination.schema.js';
import type { ActivityCatalogListResponseDto } from './dto/activity-catalog-response.dto.js';
import { CondonationPlanMapper } from './mapper/condonation-plan.mapper.js';
import { activityCatalogListResponseSchema } from './schemas/activity-catalog-response.schema.js';
import { ActivityCatalogService } from './services/activity-catalog.service.js';

/**
 * Activities a condonation plan may commit to. The module registers this
 * controller before the plans one, so `activity-catalog` never reaches the
 * `:id` route.
 */
@ApiTags('Condonation plans')
@ApiBearerAuth()
@Controller('condonation-plans')
export class ActivityCatalogController {
  constructor(private readonly catalog: ActivityCatalogService) {}

  @Get('activity-catalog')
  @RequirePermission(
    Permission.PLAN_EDIT,
    Permission.PLAN_APPROVE,
    Permission.PLAN_ACTIVITIES_RECORD,
  )
  @ApiOperation({
    summary: 'List the activity catalog',
    description:
      'Active activities of the condonation plan, sorted by name, with the "Other" option last. "Other" needs a description in the plan.',
  })
  @ApiOkResponse({
    description: 'One page of catalog activities.',
    standardSchema: activityCatalogListResponseSchema,
  })
  async findActive(
    @Query({ schema: paginationSchema }) pagination: PaginationQueryDto,
  ): Promise<ActivityCatalogListResponseDto> {
    return CondonationPlanMapper.toCatalogList(
      await this.catalog.findActive(pagination),
    );
  }
}
