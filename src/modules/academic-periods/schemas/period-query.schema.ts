import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import { searchSchema } from '../../../common/schemas/text.schema.js';
import { periodStatusSchema } from './period-response.schema.js';

export const periodQuerySchema = paginationSchema.extend({
  status: periodStatusSchema.optional(),
  search: searchSchema.optional(),
});
