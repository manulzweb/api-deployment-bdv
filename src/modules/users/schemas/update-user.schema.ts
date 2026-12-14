import { z } from 'zod';
import {
  identifierSchema,
  reasonSchema,
} from '../../../common/schemas/text.schema.js';
import {
  assignableRoleSchema,
  createUserSchema,
} from './create-user.schema.js';

const MIN_REASON_LENGTH = 5;

/** Explanation that every change to an account must carry. */
const userReasonSchema = reasonSchema.min(MIN_REASON_LENGTH);

export const updateUserSchema = z
  .strictObject({
    name: createUserSchema.shape.name.optional(),
    role: assignableRoleSchema.optional(),
    iesId: identifierSchema.nullable().optional(),
    reason: userReasonSchema,
  })
  .refine(
    ({ reason: _reason, ...changes }) =>
      Object.values(changes).some((value) => value !== undefined),
    { message: 'At least one editable field must be provided.' },
  );

export const changeUserStatusSchema = z.strictObject({
  reason: userReasonSchema,
});
