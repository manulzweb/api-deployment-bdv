import { z } from 'zod';
import { observationsSchema } from './review-plan.schema.js';

/** What the operator asks the student to correct. */
export const returnPlanSchema = z.strictObject({
  observations: observationsSchema,
});

/** What the student answers to the operator. */
export const submitCorrectionSchema = z.strictObject({
  observations: observationsSchema,
});
