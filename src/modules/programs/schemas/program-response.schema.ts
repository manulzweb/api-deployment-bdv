import { z } from 'zod';
import { ProgramSchedule } from '../../../common/enums/index.js';

export const programScheduleSchema = z.enum(ProgramSchedule);

export const programResponseSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  ies: z.strictObject({ id: z.string(), name: z.string() }),
  name: z.string(),
  durationSemesters: z.number().int(),
  schedule: programScheduleSchema,
  active: z.boolean(),
  beneficiaryCount: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const programPageSchema = z.strictObject({
  data: z.array(programResponseSchema),
  meta: z.strictObject({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
    hasNext: z.boolean(),
    hasPrev: z.boolean(),
  }),
});

export const programKpisSchema = z.strictObject({
  total: z.number().int(),
  active: z.number().int(),
  inactive: z.number().int(),
  linkedBeneficiaries: z.number().int(),
});
