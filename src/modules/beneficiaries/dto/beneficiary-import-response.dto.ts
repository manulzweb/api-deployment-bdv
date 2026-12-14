import type { z } from 'zod';

import type { beneficiaryImportResponseSchema } from '../schemas/beneficiary-import-response.schema.js';

export type BeneficiaryImportResponseDto = z.infer<
  typeof beneficiaryImportResponseSchema
>;

/** One rejected row of the report. */
export type ImportRejectionDto =
  BeneficiaryImportResponseDto['rejected'][number];
