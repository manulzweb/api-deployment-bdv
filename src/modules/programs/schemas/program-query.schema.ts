import { z } from 'zod';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import {
  identifierSchema,
  searchSchema,
} from '../../../common/schemas/text.schema.js';
import { programScheduleSchema } from './program-response.schema.js';

export const programKpisQuerySchema = z.strictObject({
  iesId: identifierSchema.optional(),
});

export const programQuerySchema = paginationSchema.extend({
  iesId: identifierSchema.optional(),
  schedule: programScheduleSchema.optional(),
  /** `true` lists the programs that can receive beneficiaries. */
  active: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  /** Part of the program name, ignoring case. */
  search: searchSchema.optional(),
});
