import { ReadCache } from '../../../common/ports/read-cache.js';
import { PassThroughReadCache } from '../../../common/utils/pass-through-caches.js';
import { Injectable, Optional } from '@nestjs/common';
import type { Page } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { toPage } from '../../../common/utils/to-page.js';
import type { ActivityCatalogItem } from '../condonation-plans.types.js';
import { ActivityCatalogDao } from '../dao/activity-catalog.dao.js';

/** The activities a plan may commit to (F9 step 1). */
@Injectable()
export class ActivityCatalogService {
  constructor(
    private readonly catalog: ActivityCatalogDao,
    @Optional()
    private readonly cache: ReadCache = new PassThroughReadCache(),
  ) {}

  findActive(
    pagination: PaginationQueryDto,
  ): Promise<Page<ActivityCatalogItem>> {
    return this.cache.getOrLoad(
      {
        namespace: 'activity-catalog',
        key: JSON.stringify(pagination),
        ttlSeconds: 900,
      },
      async () => {
        const { data, total } = await this.catalog.findActive(pagination);
        return toPage(data, total, pagination);
      },
    );
  }
}
