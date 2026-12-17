import { z } from 'zod';
import { identifierSchema } from '../../../common/schemas/text.schema.js';
import { ASSIGNABLE_ROLES } from '../users.types.js';

const MAX_NAME_LENGTH = 150;

export const assignableRoleSchema = z.enum(ASSIGNABLE_ROLES);

export const createUserSchema = z.strictObject({
  email: z.email().trim().toLowerCase().max(254),
  name: z
    .string()
    .trim()
    .min(1)
    .max(MAX_NAME_LENGTH)
    .meta({ example: 'Ana Pérez' }),
  role: assignableRoleSchema,
  // Required for IES_OPERATOR and forbidden for the Secretariat roles.
  iesId: identifierSchema.nullable().optional(),
});
