import { z } from 'zod';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';

export const activityCatalogItemResponseSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  /** The "Other" option: the plan must describe the activity. */
  isOther: z.boolean(),
});

export const activityCatalogListResponseSchema = pageResponseSchema(
  activityCatalogItemResponseSchema,
);
