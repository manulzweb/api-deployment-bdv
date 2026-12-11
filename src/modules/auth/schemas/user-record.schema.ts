import { z } from 'zod';
import { Role } from '../constants/roles.constants.js';

/**
 * `user` row read from the database, once validated: the role must be a
 * known one. AuthenticatedUserService (layer 4) uses it to build the AuthUser.
 */
export const userRecordSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.enum(Role),
  iesId: z.string().nullable(),
  studentId: z.string().nullable(),
});

export type ValidUserRecord = z.infer<typeof userRecordSchema>;
