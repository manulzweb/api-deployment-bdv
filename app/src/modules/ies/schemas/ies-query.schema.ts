import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import { searchSchema } from '../../../common/schemas/text.schema.js';
import { iesStatusSchema } from './ies-response.schema.js';

export const iesQuerySchema = paginationSchema.extend({
  status: iesStatusSchema.optional(),
  search: searchSchema.optional(),
});
