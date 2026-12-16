import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
import { beneficiaryResponseSchema } from './beneficiary-response.schema.js';

export const beneficiaryListResponseSchema = pageResponseSchema(
  beneficiaryResponseSchema,
);
