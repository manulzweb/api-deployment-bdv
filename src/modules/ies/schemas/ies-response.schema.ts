import { z } from 'zod';
import { IesStatus } from '../../../common/enums/index.js';
import { createIesSchema } from './create-ies.schema.js';

export const iesStatusSchema = z.enum(IesStatus);

export const iesResponseSchema = createIesSchema.extend({
  id: z.string(),
  contactInfo: createIesSchema.shape.contactInfo.unwrap(),
  status: iesStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const iesListResponseSchema = z.array(iesResponseSchema);
