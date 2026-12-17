import { describe, expect, it } from 'vitest';
import { Role } from '../../../common/enums/index.js';
import { createUserSchema } from './create-user.schema.js';
import {
  updateUserSchema,
  changeUserStatusSchema,
} from './update-user.schema.js';
import { userQuerySchema } from './user-query.schema.js';

describe('user schemas', () => {
  it('normalizes the email and accepts assignable roles', () => {
    const parsed = createUserSchema.parse({
      email: 'Ana@Example.COM',
      name: ' Ana ',
      role: Role.SUPERVISOR,
    });
    expect(parsed).toMatchObject({ email: 'ana@example.com', name: 'Ana' });
  });

  it('rejects STUDENT, unknown fields and protected fields', () => {
    const base = { email: 'a@example.com', name: 'A' };
    expect(
      createUserSchema.safeParse({ ...base, role: Role.STUDENT }).success,
    ).toBe(false);
    expect(
      createUserSchema.safeParse({
        ...base,
        role: Role.ADMIN,
        status: 'ACTIVE',
      }).success,
    ).toBe(false);
    expect(
      createUserSchema.safeParse({ ...base, role: Role.ADMIN, studentId: 'x' })
        .success,
    ).toBe(false);
  });

  it('requires a reason and at least one change to update', () => {
    expect(updateUserSchema.safeParse({ reason: 'Because' }).success).toBe(
      false,
    );
    expect(updateUserSchema.safeParse({ name: 'A' }).success).toBe(false);
    expect(
      updateUserSchema.safeParse({ name: 'A', reason: 'abc' }).success,
    ).toBe(false);
    expect(
      updateUserSchema.safeParse({ name: 'A', reason: 'Rename' }).success,
    ).toBe(true);
  });

  it('requires a known status and a reason to change the status', () => {
    expect(changeUserStatusSchema.safeParse({}).success).toBe(false);
    expect(
      changeUserStatusSchema.safeParse({ reason: 'Left the IES' }).success,
    ).toBe(false);
    expect(
      changeUserStatusSchema.safeParse({
        status: 'GONE',
        reason: 'Left the IES',
      }).success,
    ).toBe(false);
    expect(
      changeUserStatusSchema.safeParse({
        status: 'INACTIVE',
        reason: 'Left the IES',
      }).success,
    ).toBe(true);
  });

  it('coerces the pagination of the query', () => {
    expect(userQuerySchema.parse({ page: '2' })).toMatchObject({
      page: 2,
      limit: 20,
    });
    expect(userQuerySchema.safeParse({ role: 'OTHER' }).success).toBe(false);
  });
});
