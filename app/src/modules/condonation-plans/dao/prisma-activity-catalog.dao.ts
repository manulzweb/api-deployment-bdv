import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { ActivityCatalogItem } from '../condonation-plans.types.js';
import { ActivityCatalogDao } from './activity-catalog.dao.js';

const CATALOG_COLUMNS = {
  id: true,
  name: true,
  isOther: true,
  active: true,
} as const;

/** The activity catalog in `public.activity_catalog`. */
@Injectable()
export class PrismaActivityCatalogDao extends ActivityCatalogDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findActive({
    page,
    limit,
  }: PaginationQueryDto): Promise<PageRows<ActivityCatalogItem>> {
    const where = { active: true };
    const [data, total] = await Promise.all([
      this.prisma.activityCatalogItem.findMany({
        where,
        select: CATALOG_COLUMNS,
        // false sorts before true: "Other" goes last.
        orderBy: [{ isOther: 'asc' }, { name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.activityCatalogItem.count({ where }),
    ]);
    return { data, total };
  }

  findByIds(ids: readonly string[]): Promise<ActivityCatalogItem[]> {
    return this.prisma.activityCatalogItem.findMany({
      where: { id: { in: [...ids] } },
      select: CATALOG_COLUMNS,
    });
  }
}
