import { z } from 'zod';
import {
  WellbeingDimension,
  WellbeingScale,
} from '../../../common/enums/index.js';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';

export const wellbeingIndicatorResponseSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  trackingRecordId: z.string(),
  cycle: z.int().positive(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  dimension: z.enum(WellbeingDimension),
  indicator: z
    .string()
    .describe(
      'PHYSICAL_HEALTH, EMOTIONAL_SOCIAL, GOALS_MOTIVATION or ACTION_PLAN; rows registered before HU-12 keep their original name.',
    ),
  scale: z
    .enum(WellbeingScale)
    .nullable()
    .describe('Null only on rows registered before HU-12, without a scale.'),
  value: z
    .union([z.string(), z.int()])
    .describe(
      'LOW, MEDIUM or HIGH on the LEVEL scale; an integer from 1 to 5 on the NUMERIC scale. It is not a risk level.',
    ),
  notes: z.string().nullable(),
  registeredById: z.string().nullable(),
  updatedById: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const wellbeingIndicatorPageResponseSchema = pageResponseSchema(
  wellbeingIndicatorResponseSchema,
);
