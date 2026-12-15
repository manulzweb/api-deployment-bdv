import { z } from 'zod';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
import { PeriodStatus } from '../../../common/enums/index.js';
import { periodCodeSchema, windowLabelSchema } from './create-period.schema.js';

const dateWindowResponseSchema = windowLabelSchema.extend({
  startDate: z.iso.datetime(),
  endDate: z.iso.datetime(),
});

export const periodStatusSchema = z.enum(PeriodStatus);

export const periodResponseSchema = z.strictObject({
  id: z.string(),
  code: periodCodeSchema,
  startDate: z.iso.datetime(),
  endDate: z.iso.datetime(),
  gradeDeadline: z.iso.datetime(),
  gradeCutoffWindows: z.array(dateWindowResponseSchema),
  selfReportWindows: z.array(dateWindowResponseSchema),
  status: periodStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const periodListResponseSchema =
  pageResponseSchema(periodResponseSchema);

export const periodIesConfigResponseSchema = z.strictObject({
  id: z.string(),
  periodId: z.string(),
  iesId: z.string(),
  extendedDeadline: z.iso.datetime().nullable(),
  extensionReason: z.string().nullable(),
  closed: z.boolean(),
  closedAt: z.iso.datetime().nullable(),
  closingReason: z.string().nullable(),
  closureRequestedAt: z.iso.datetime().nullable(),
  closureRequestedById: z.string().nullable(),
  closureRequestReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const periodIesConfigListResponseSchema = pageResponseSchema(
  periodIesConfigResponseSchema,
);
