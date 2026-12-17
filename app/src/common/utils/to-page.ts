import type { Page } from '../dto/page.js';
import type { PaginationQueryDto } from '../dto/pagination-query.dto.js';

/** Builds a {@link Page} from the rows of one page and the total count. */
export function toPage<T>(
  data: T[],
  total: number,
  { page, limit }: PaginationQueryDto,
): Page<T> {
  const totalPages = Math.ceil(total / limit);
  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}
