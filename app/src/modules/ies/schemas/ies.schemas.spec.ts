import { describe, expect, it } from 'vitest';
import { createIesSchema } from './create-ies.schema.js';
import { updateIesSchema } from './update-ies.schema.js';

describe('createIesSchema', () => {
  const valid = { name: 'University', taxId: '890102257-3' };

  it('normalizes the name and the NIT', () => {
    expect(
      createIesSchema.parse({ name: '  University ', taxId: ' 890 - 3 ' }),
    ).toEqual({ name: 'University', taxId: '890-3' });
  });

  it.each([
    ['a blank name', { ...valid, name: '  ' }],
    ['a blank NIT', { ...valid, taxId: '  ' }],
    ['a NIT with a path separator', { ...valid, taxId: '890/3' }],
    ['a NIT with two dots in a row', { ...valid, taxId: '890..3' }],
    ['an unknown property', { ...valid, status: 'ACTIVE' }],
    ['an invalid email', { ...valid, contactInfo: { email: 'x' } }],
  ])('rejects %s', (_case, body) => {
    expect(createIesSchema.safeParse(body).success).toBe(false);
  });
});

describe('updateIesSchema', () => {
  it('requires a field to change besides the reason', () => {
    expect(updateIesSchema.safeParse({}).success).toBe(false);
    expect(updateIesSchema.safeParse({ reason: 'Adjustment' }).success).toBe(
      false,
    );
    expect(updateIesSchema.safeParse({ contactInfo: null }).success).toBe(true);
  });

  it('rejects an unknown status', () => {
    expect(updateIesSchema.safeParse({ status: 'OTRO' }).success).toBe(false);
  });
});
