import { z } from 'zod';
import {
  CondonationPlanStatus,
  DurationUnit,
} from '../../../common/enums/index.js';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';

/** The plan as it was sent to review. */
const planContentResponseSchema = z.strictObject({
  periodId: z.string(),
  modality: z.string(),
  year: z.number().int(),
  objectives: z.string(),
  description: z.string().nullable(),
  durationValue: z.number(),
  durationUnit: z.enum(DurationUnit),
  intensityHours: z.number(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  activities: z.array(
    z.strictObject({
      catalogItemId: z.string(),
      description: z.string().nullable(),
      committedHours: z.number(),
    }),
  ),
});

export const planVersionResponseSchema = z.strictObject({
  id: z.string().min(1),
  version: z.number().int().min(1),
  /** IN_REVIEW until reviewed, then APPROVED or REJECTED. */
  status: z.enum(CondonationPlanStatus),
  comment: z.string().nullable(),
  content: planContentResponseSchema.nullable(),
  submittedById: z.string().min(1),
  submittedAt: z.iso.datetime(),
});

export const planVersionListResponseSchema = pageResponseSchema(
  planVersionResponseSchema,
);
