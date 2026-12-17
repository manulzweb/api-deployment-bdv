import type { z } from 'zod';
import type {
  changeUserStatusSchema,
  updateUserSchema,
} from '../schemas/update-user.schema.js';

export type UpdateUserDto = z.infer<typeof updateUserSchema>;

export type ChangeUserStatusDto = z.infer<typeof changeUserStatusSchema>;
