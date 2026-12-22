import { z } from 'zod';
import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
} from '../../../common/enums/index.js';
import { dateToCalendarDate } from './calendar-date.js';

/** DATE columns arrive as a Date at UTC midnight; the entity keeps a string. */
const dateColumnSchema = z
  .union([z.date(), z.iso.date()])
  .transform((value) =>
    value instanceof Date ? dateToCalendarDate(value) : value,
  );

/**
 * A row of `public.v_beneficiaries`: every tenant column plus the id of the
 * IES that owns it. Parsing it avoids trusting raw-query results with a cast.
 */
export const beneficiaryRowSchema = z.object({
  id: z.string().min(1),
  ies_id: z.string().min(1),
  full_name: z.string(),
  document_number: z.string(),
  email: z.string(),
  phone: z.string(),
  sex: z.enum(['FEMALE', 'MALE', 'OTHER', 'NOT_REPORTED']),
  origin_school: z.string(),
  program_id: z.string(),
  current_semester: z.number().int(),
  admission_date: dateColumnSchema,
  cohort_year: z.number().int(),
  // The view casts USER-DEFINED columns to text.
  status: z.enum(BeneficiaryStatus),
  status_cause: z.enum(BeneficiaryStatusCause).nullable(),
  created_at: z.date(),
  updated_at: z.date(),
});

export type BeneficiaryRow = z.infer<typeof beneficiaryRowSchema>;
