import { Injectable } from '@nestjs/common';
import type { Page } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { toPage } from '../../../common/utils/to-page.js';
import type { ActivityCatalogItem } from '../condonation-plans.types.js';
import { ActivityCatalogDao } from '../dao/activity-catalog.dao.js';

/** The activities a plan may commit to (F9 step 1). */
@Injectable()
export class ActivityCatalogService {
  constructor(private readonly catalog: ActivityCatalogDao) {}

  async findActive(
    pagination: PaginationQueryDto,
  ): Promise<Page<ActivityCatalogItem>> {
    const { data, total } = await this.catalog.findActive(pagination);
    return toPage(data, total, pagination);
  }
}
