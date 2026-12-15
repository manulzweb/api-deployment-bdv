import { z } from 'zod';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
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

export const programPageSchema = pageResponseSchema(programResponseSchema);

export const programKpisSchema = z.strictObject({
  total: z.number().int(),
  active: z.number().int(),
  inactive: z.number().int(),
  linkedBeneficiaries: z.number().int(),
});
