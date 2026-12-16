import type { z } from 'zod';

import { beneficiaryListResponseSchema } from '../schemas/beneficiary-list-response.schema.js';

export type BeneficiaryListResponseDto = z.infer<
  typeof beneficiaryListResponseSchema
>;
