import { z } from 'zod';
import { Role, UserStatus } from '../../../common/enums/index.js';
import { paginationSchema } from '../../../common/schemas/pagination.schema.js';
import {
  identifierSchema,
  searchSchema,
} from '../../../common/schemas/text.schema.js';

export const userQuerySchema = paginationSchema.extend({
  staffOnly: z.literal('true').optional(),
  role: z.enum(Role).optional(),
  status: z.enum(UserStatus).optional(),
  iesId: identifierSchema.optional(),
  search: searchSchema.optional(),
});
