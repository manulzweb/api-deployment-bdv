import type { z } from 'zod';
import type {
  userPageResponseSchema,
  userResponseSchema,
} from '../schemas/user-response.schema.js';

export type UserResponseDto = z.infer<typeof userResponseSchema>;

export type UserPageResponseDto = z.infer<typeof userPageResponseSchema>;
