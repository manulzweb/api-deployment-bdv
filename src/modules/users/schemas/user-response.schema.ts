import { z } from 'zod';
import { Role, UserStatus } from '../../../common/enums/index.js';

export const userResponseSchema = z.strictObject({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.enum(Role),
  status: z.enum(UserStatus),
  iesId: z.string().nullable(),
  studentId: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const userPageResponseSchema = z.strictObject({
  data: z.array(userResponseSchema),
  meta: z.strictObject({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
    hasNext: z.boolean(),
    hasPrev: z.boolean(),
  }),
});
