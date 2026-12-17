import { z } from 'zod';
import { GradingModelType } from '../../../common/enums/index.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import { searchSchema } from '../../../common/schemas/text.schema.js';

export const gradingModelQuerySchema = paginationSchema.extend({
  modelType: z.enum(GradingModelType).optional(),
  /** Matches the code or the name. */
  search: searchSchema.optional(),
});
