import type { z } from 'zod';

import { beneficiaryResponseSchema } from '../schemas/beneficiary-response.schema.js';

export type BeneficiaryResponseDto = z.infer<typeof beneficiaryResponseSchema>;
