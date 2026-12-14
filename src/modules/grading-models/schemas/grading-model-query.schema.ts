import { z } from 'zod';
import { GradingModelType } from '../../../common/enums/index.js';
import { searchSchema } from '../../../common/schemas/text.schema.js';

export const gradingModelQuerySchema = z.strictObject({
  modelType: z.enum(GradingModelType).optional(),
  /** Matches the code or the name. */
  search: searchSchema.optional(),
});
