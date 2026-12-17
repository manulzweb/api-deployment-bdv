import { describe, expect, it } from 'vitest';
import { createProgramSchema } from './create-program.schema.js';
import { programQuerySchema } from './program-query.schema.js';
import { updateProgramStatusSchema } from './update-program-status.schema.js';
import { updateProgramSchema } from './update-program.schema.js';

describe('createProgramSchema', () => {
  const valid = {
    iesId: 'ies-1',
    name: 'Derecho',
    durationSemesters: 10,
    schedule: 'DAY',
  };

  it('trims the name', () => {
    expect(createProgramSchema.parse({ ...valid, name: '  Derecho ' })).toEqual(
      valid,
    );
  });

  it.each([
    ['a blank name', { ...valid, name: '  ' }],
    ['a duration of zero', { ...valid, durationSemesters: 0 }],
    ['a fractional duration', { ...valid, durationSemesters: 2.5 }],
    ['a duration above the limit', { ...valid, durationSemesters: 21 }],
    ['an unknown schedule', { ...valid, schedule: 'WEEKEND' }],
    ['an unknown property', { ...valid, active: false }],
  ])('rejects %s', (_case, body) => {
    expect(createProgramSchema.safeParse(body).success).toBe(false);
  });
});

describe('updateProgramSchema', () => {
  it('requires a field to change besides the reason', () => {
    expect(updateProgramSchema.safeParse({}).success).toBe(false);
    expect(updateProgramSchema.safeParse({ reason: 'Fix' }).success).toBe(
      false,
    );
    expect(updateProgramSchema.safeParse({ name: 'Derecho' }).success).toBe(
      true,
    );
  });

  it('rejects moving the program to another IES or changing its status', () => {
    expect(updateProgramSchema.safeParse({ iesId: 'ies-2' }).success).toBe(
      false,
    );
    expect(updateProgramSchema.safeParse({ active: false }).success).toBe(
      false,
    );
  });
});

describe('updateProgramStatusSchema', () => {
  it('requires a boolean status', () => {
    expect(updateProgramStatusSchema.safeParse({}).success).toBe(false);
    expect(
      updateProgramStatusSchema.safeParse({ active: 'false' }).success,
    ).toBe(false);
    expect(
      updateProgramStatusSchema.parse({ active: false, reason: 'Closed' }),
    ).toEqual({ active: false, reason: 'Closed' });
  });
});

describe('programQuerySchema', () => {
  it('applies the default page and reads the status as a boolean', () => {
    expect(programQuerySchema.parse({ active: 'false' })).toEqual({
      page: 1,
      limit: 20,
      active: false,
    });
    expect(programQuerySchema.parse({ active: 'true' }).active).toBe(true);
  });

  it('rejects an unknown status or filter', () => {
    expect(programQuerySchema.safeParse({ active: 'maybe' }).success).toBe(
      false,
    );
    expect(programQuerySchema.safeParse({ status: 'ACTIVE' }).success).toBe(
      false,
    );
  });
});
