import type { z } from 'zod';

import { beneficiaryIdSchema } from '../schemas/beneficiary-id.schema.js';

export type BeneficiaryIdDto = z.infer<typeof beneficiaryIdSchema>;
