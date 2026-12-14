import { z } from 'zod';
import { identifierSchema } from '../../../common/schemas/text.schema.js';
import { programScheduleSchema } from './program-response.schema.js';

/** Upper bound that keeps the value within a Postgres integer column. */
const MAX_DURATION_SEMESTERS = 20;

export const createProgramSchema = z.strictObject({
  iesId: identifierSchema,
  name: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .meta({ example: 'Ingeniería de Sistemas' }),
  durationSemesters: z
    .number()
    .int()
    .min(1)
    .max(MAX_DURATION_SEMESTERS)
    .meta({ example: 10 }),
  schedule: programScheduleSchema,
});
