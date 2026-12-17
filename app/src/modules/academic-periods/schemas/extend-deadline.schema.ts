import { z } from 'zod';
import { endOfDayInputSchema } from '../../../common/schemas/date.schema.js';
import { reasonSchema } from '../../../common/schemas/text.schema.js';

export const extendDeadlineSchema = z.strictObject({
  newDeadline: endOfDayInputSchema,
  reason: reasonSchema,
});
