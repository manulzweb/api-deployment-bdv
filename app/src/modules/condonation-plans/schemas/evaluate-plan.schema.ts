import { z } from 'zod';
import { CondonationPlanStatus } from '../../../common/enums/index.js';
import { observationsSchema } from './review-plan.schema.js';

/** Result of the activity report (F9 step 8); each one sets the semaphore. */
export const evaluatePlanSchema = z.strictObject({
  result: z.enum([
    CondonationPlanStatus.COMPLETED,
    CondonationPlanStatus.PARTIAL,
    CondonationPlanStatus.NOT_COMPLETED,
  ]),
  observations: observationsSchema.optional(),
});
