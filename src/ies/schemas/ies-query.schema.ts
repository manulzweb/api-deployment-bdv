import { z } from 'zod';
import { searchSchema } from '../../common/schemas/text.schema.js';
import { iesStatusSchema } from './ies-response.schema.js';

export const iesQuerySchema = z.strictObject({
  estado: iesStatusSchema.optional(),
  search: searchSchema.optional(),
});
