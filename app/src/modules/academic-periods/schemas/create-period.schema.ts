import { z } from 'zod';
import {
  dateInputSchema,
  endOfDayInputSchema,
} from '../../../common/schemas/date.schema.js';

export const windowLabelSchema = z.strictObject({
  name: z.string().trim().min(1).max(150).optional(),
  modelId: z.string().trim().min(1).max(100).optional(),
  iesId: z.string().trim().min(1).max(100).optional(),
  cutoffOrder: z.number().int().min(1).optional(),
});

const dateWindowSchema = windowLabelSchema.extend({
  startDate: dateInputSchema,
  endDate: endOfDayInputSchema,
});

export const periodCodeSchema = z
  .string()
  .trim()
  .min(1)
  .max(30)
  .meta({ example: '2027-01' });

export const createPeriodSchema = z.strictObject({
  code: periodCodeSchema,
  startDate: dateInputSchema,
  endDate: endOfDayInputSchema,
  gradeDeadline: endOfDayInputSchema,
  gradeCutoffWindows: z.array(dateWindowSchema).optional(),
  selfReportWindows: z.array(dateWindowSchema).optional(),
});
