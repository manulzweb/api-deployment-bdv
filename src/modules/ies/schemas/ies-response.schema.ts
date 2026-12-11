import { z } from 'zod';
import { createIesSchema } from './create-ies.schema.js';

export const iesStatusSchema = z.enum(['DRAFT', 'ACTIVE', 'INACTIVE']);

export const iesResponseSchema = createIesSchema.extend({
  id: z.string(),
  contactInfo: createIesSchema.shape.contactInfo.unwrap(),
  status: iesStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const iesListResponseSchema = z.array(iesResponseSchema);
