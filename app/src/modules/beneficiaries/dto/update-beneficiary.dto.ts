import type { z } from 'zod';

import { updateBeneficiarySchema } from '../schemas/update-beneficiary.schema.js';

export type UpdateBeneficiaryDto = z.infer<typeof updateBeneficiarySchema>;
