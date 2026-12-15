import { z } from 'zod';
import { reasonSchema } from '../../../common/schemas/text.schema.js';
import { endOfDayInputSchema } from '../../../common/schemas/date.schema.js';

export const reopenPeriodSchema = z.strictObject({
  reason: reasonSchema,
  gradeDeadline: endOfDayInputSchema,
  endDate: endOfDayInputSchema.optional(),
});
