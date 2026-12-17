import type { z } from 'zod';

import { beneficiaryQuerySchema } from '../schemas/beneficiary-query.schema.js';

export type BeneficiaryQueryDto = z.infer<typeof beneficiaryQuerySchema>;
