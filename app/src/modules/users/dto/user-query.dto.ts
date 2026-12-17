import type { z } from 'zod';
import type { userQuerySchema } from '../schemas/user-query.schema.js';

export type UserQueryDto = z.infer<typeof userQuerySchema>;
