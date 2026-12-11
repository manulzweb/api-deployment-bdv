import { z } from 'zod';
import { searchSchema } from '../../common/schemas/text.schema.js';
import { periodStatusSchema } from './period-response.schema.js';

export const periodQuerySchema = z.strictObject({
  estado: periodStatusSchema.optional(),
  search: searchSchema.optional(),
});
