import { z } from 'zod';

/**
 * Why a row was not imported. INVALID_ROW and DUPLICATE_IN_FILE come from
 * the workbook itself; ALREADY_REGISTERED and NOT_FOUND come from the
 * registration rules (document in use, IES or program missing, or outside
 * the user's scope).
 */
export const importRejectionReasonSchema = z.enum([
  'INVALID_ROW',
  'DUPLICATE_IN_FILE',
  'ALREADY_REGISTERED',
  'EMAIL_IN_USE',
  'NOT_FOUND',
]);

const rowNumberSchema = z.number().int().min(2);

const importRowErrorSchema = z.strictObject({
  field: z.string().nullable(),
  message: z.string(),
});

/**
 * Report of a bulk import.
 * `validRows` passed the template checks; `importedRows` were actually
 * stored. Every data row ends up either imported or rejected.
 */
export const beneficiaryImportResponseSchema = z.strictObject({
  totalRows: z.number().int().min(0),
  validRows: z.number().int().min(0),
  importedRows: z.number().int().min(0),
  rejectedRows: z.number().int().min(0),
  imported: z.array(z.strictObject({ row: rowNumberSchema, id: z.string() })),
  rejected: z.array(
    z.strictObject({
      row: rowNumberSchema,
      reason: importRejectionReasonSchema,
      errors: z.array(importRowErrorSchema).min(1),
    }),
  ),
});

/**
 * Review of a workbook before importing it. `validRows` would be registered
 * if the workbook were imported now; nothing is stored.
 */
export const beneficiaryImportValidationSchema =
  beneficiaryImportResponseSchema.pick({
    totalRows: true,
    validRows: true,
    rejectedRows: true,
    rejected: true,
  });
