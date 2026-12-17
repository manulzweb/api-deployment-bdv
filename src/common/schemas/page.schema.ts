import { z } from 'zod';

/** `meta` of every paginated list; see {@link Page}. */
const pageMetaSchema = z.strictObject({
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
  hasNext: z.boolean(),
  hasPrev: z.boolean(),
});

/**
 * Response of every list route: one page of items and its `meta`, so all the
 * collections of the API share one format.
 */
export function pageResponseSchema<Item extends z.ZodType>(item: Item) {
  return z.strictObject({ data: z.array(item), meta: pageMetaSchema });
}
