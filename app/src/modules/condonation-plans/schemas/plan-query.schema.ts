import { z } from 'zod';
import { CondonationPlanStatus } from '../../../common/enums/index.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import { identifierSchema } from '../../../common/schemas/text.schema.js';
import { PLAN_YEAR_RANGE } from './create-plan.schema.js';

/** Filters of the plan list; the user's scope narrows them further. */
export const planQuerySchema = paginationSchema.extend({
  beneficiaryId: identifierSchema.optional(),
  iesId: identifierSchema.optional(),
  periodId: identifierSchema.optional(),
  status: z.enum(CondonationPlanStatus).optional(),
  year: z.coerce
    .number()
    .int()
    .min(PLAN_YEAR_RANGE.min)
    .max(PLAN_YEAR_RANGE.max)
    .optional(),
});
