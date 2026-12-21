import { z } from 'zod';
import { planContentShape } from './create-plan.schema.js';

/**
 * Correction of a DRAFT or REJECTED plan. `activities`, when present,
 * replaces the whole list. The beneficiary of a plan never changes.
 */
export const updatePlanSchema = z
  .strictObject(planContentShape)
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, {
    message: 'Provide at least one field to update.',
  });
