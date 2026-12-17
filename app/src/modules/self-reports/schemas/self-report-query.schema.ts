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
 * The five filters of the functional description: start and end date,
 * student document, university (IES) and program. A date without time is the
 * start (`dateFrom`) or the end (`dateTo`) of that day in Colombia; both
 * limits are inclusive. The document is text, compared exactly.
 */
const filterShape = {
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
};

const datesInOrder = ({
  dateFrom,
  dateTo,
}: {
  dateFrom?: Date;
  dateTo?: Date;
}) => !dateFrom || !dateTo || dateFrom <= dateTo;

const datesInOrderMessage = {
  message: 'dateFrom cannot be after dateTo.',
  path: ['dateFrom'],
};

/** Filters and pagination of the list. */
export const selfReportQuerySchema = paginationSchema
  .extend(filterShape)
  .refine(datesInOrder, datesInOrderMessage);

/**
 * The same filters for the export, which takes every matching row.
 * `DETAILED` adds one column per question with the answer chosen.
 */
export const selfReportExportQuerySchema = z
  .strictObject({
    ...filterShape,
    format: z.enum(['SUMMARY', 'DETAILED']).default('SUMMARY'),
  })
  .refine(datesInOrder, datesInOrderMessage);
