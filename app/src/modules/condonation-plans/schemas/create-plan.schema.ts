import { z } from 'zod';
import { DurationUnit } from '../../../common/enums/index.js';
import { identifierSchema } from '../../../common/schemas/text.schema.js';
import { hoursSchema } from './hours.schema.js';

/** Years a plan may belong to. */
export const PLAN_YEAR_RANGE = { min: 2020, max: 2100 } as const;

/** A plan commits to at least one activity and to no more than this. */
const MAX_PLAN_ACTIVITIES = 20;

/** Largest duration value (DECIMAL(7, 2) in the database). */
const MAX_DURATION_VALUE = 10_000;

const MAX_LONG_TEXT = 5000;
const MAX_ACTIVITY_DESCRIPTION = 1000;

/** An activity chosen from the catalog; "Other" needs a description. */
const planActivityInputSchema = z.strictObject({
  catalogItemId: identifierSchema,
  description: z
    .string()
    .trim()
    .min(1)
    .max(MAX_ACTIVITY_DESCRIPTION)
    .optional(),
  committedHours: hoursSchema,
});

/** Fields of the plan the operator writes and may correct after a rejection. */
export const planContentShape = {
  periodId: identifierSchema,
  modality: z.string().trim().min(1).max(100),
  year: z.number().int().min(PLAN_YEAR_RANGE.min).max(PLAN_YEAR_RANGE.max),
  objectives: z.string().trim().min(1).max(MAX_LONG_TEXT),
  description: z.string().trim().min(1).max(MAX_LONG_TEXT).optional(),
  durationValue: z.number().positive().max(MAX_DURATION_VALUE),
  durationUnit: z.enum(DurationUnit),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  activities: z.array(planActivityInputSchema).min(1).max(MAX_PLAN_ACTIVITIES),
};

/** New plan in DRAFT for a beneficiary (F9 step 1). */
export const createPlanSchema = z.strictObject({
  beneficiaryId: identifierSchema,
  ...planContentShape,
});
