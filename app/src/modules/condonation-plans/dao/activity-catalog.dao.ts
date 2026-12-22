import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { ActivityCatalogItem } from '../condonation-plans.types.js';

/** The configurable activity catalog, shared by every IES. */
export abstract class ActivityCatalogDao {
  /** Active items sorted by name, "Other" last. */
  abstract findActive(
    pagination: PaginationQueryDto,
  ): Promise<PageRows<ActivityCatalogItem>>;
  /** Items with these ids, active or not. */
  abstract findByIds(ids: readonly string[]): Promise<ActivityCatalogItem[]>;
}
