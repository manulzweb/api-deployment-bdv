import { z } from 'zod';
export const improvementSchema = z.strictObject({
  id: z.string(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  semester: z.number().int().positive(),
  status: z.string(),
  description: z.string(),
  assigneeId: z.string(),
  alertId: z.string(),
});
