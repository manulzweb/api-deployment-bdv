import { z } from 'zod';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
import { IesStatus } from '../../../common/enums/index.js';
import { createIesSchema } from './create-ies.schema.js';

export const iesStatusSchema = z.enum(IesStatus);

export const iesResponseSchema = createIesSchema.extend({
  id: z.string(),
  // Read as stored: older records may predate the input rule.
  taxId: z.string(),
  contactInfo: createIesSchema.shape.contactInfo.unwrap(),
  status: iesStatusSchema,
  delegatesGradingModel: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const iesListResponseSchema = pageResponseSchema(iesResponseSchema);

export const ownIesResponseSchema = iesResponseSchema.pick({
  id: true,
  name: true,
});
