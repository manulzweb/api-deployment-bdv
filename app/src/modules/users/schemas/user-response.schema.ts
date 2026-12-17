import { z } from 'zod';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';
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

export const userPageResponseSchema = pageResponseSchema(userResponseSchema);
