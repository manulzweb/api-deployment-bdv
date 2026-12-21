import { z } from 'zod';
import { PlanReviewDecision } from '../../../common/enums/index.js';

const MAX_OBSERVATIONS = 5000;

/** Observations of a review or an evaluation. */
export const observationsSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_OBSERVATIONS);

/** Decision on a plan in review; a rejection must say why (F9 step 4). */
export const reviewPlanSchema = z
  .strictObject({
    decision: z.enum(PlanReviewDecision),
    observations: observationsSchema.optional(),
  })
  .refine(
    ({ decision, observations }) =>
      decision !== PlanReviewDecision.REJECT || observations !== undefined,
    {
      message: 'A rejection requires observations.',
      path: ['observations'],
    },
  );
