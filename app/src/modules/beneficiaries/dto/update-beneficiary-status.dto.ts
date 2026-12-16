import type { z } from 'zod';

import { updateBeneficiaryStatusSchema } from '../schemas/update-beneficiary-status.schema.js';

export type UpdateBeneficiaryStatusDto = z.infer<
  typeof updateBeneficiaryStatusSchema
>;
