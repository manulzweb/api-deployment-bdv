import { z } from 'zod';
import { createBeneficiarySchema } from '../schemas/create-beneficiary.schema.js';

export type CreateBeneficiaryDto = z.input<typeof createBeneficiarySchema>;
