import { z } from 'zod';
import {
  dateInputSchema,
  endOfDayInputSchema,
} from '../../../common/schemas/date.schema.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import { identifierSchema } from '../../../common/schemas/text.schema.js';

/** Length of `beneficiaries.document_number`. */
const MAX_DOCUMENT_NUMBER_LENGTH = 30;

/**
 * Filters of section F8.5: submission date, document, IES and program.
 * A date without time is the start (`dateFrom`) or the end (`dateTo`) of that
 * day in Colombia.
 */
export const selfReportQuerySchema = paginationSchema
  .extend({
    dateFrom: dateInputSchema.optional(),
    dateTo: endOfDayInputSchema.optional(),
    documentNumber: z
      .string()
      .trim()
      .min(1)
      .max(MAX_DOCUMENT_NUMBER_LENGTH)
      .optional(),
    iesId: identifierSchema.optional(),
    programId: identifierSchema.optional(),
  })
  .refine(
    ({ dateFrom, dateTo }) => !dateFrom || !dateTo || dateFrom <= dateTo,
    { message: 'dateFrom cannot be after dateTo.', path: ['dateFrom'] },
  );
