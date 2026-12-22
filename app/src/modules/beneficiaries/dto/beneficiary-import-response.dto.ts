import type { z } from 'zod';

import type {
  beneficiaryImportResponseSchema,
  beneficiaryImportValidationSchema,
} from '../schemas/beneficiary-import-response.schema.js';

export type BeneficiaryImportResponseDto = z.infer<
  typeof beneficiaryImportResponseSchema
>;

export type BeneficiaryImportValidationDto = z.infer<
  typeof beneficiaryImportValidationSchema
>;

/** One rejected row of the report. */
export type ImportRejectionDto =
  BeneficiaryImportResponseDto['rejected'][number];
