import { describe, expect, it } from 'vitest';
import {
  correctWellbeingIndicatorSchema,
  registerWellbeingIndicatorSchema,
  wellbeingHistoryQuerySchema,
} from './wellbeing-indicator.schema.js';

const valid = {
  dimension: 'WELLBEING',
  indicator: 'EMOTIONAL_SOCIAL',
  scale: 'LEVEL',
  value: 'HIGH',
  notes: 'Has a support network at the university.',
};

describe('registerWellbeingIndicatorSchema', () => {
  it('accepts a LEVEL value and a NUMERIC integer, with or without notes', () => {
    expect(registerWellbeingIndicatorSchema.safeParse(valid).success).toBe(
      true,
    );
    expect(
      registerWellbeingIndicatorSchema.safeParse({
        dimension: 'LIFE_PROJECT',
        indicator: 'GOALS_MOTIVATION',
        scale: 'NUMERIC',
        value: 5,
        notes: null,
      }).success,
    ).toBe(true);
  });

  it('trims the notes', () => {
    const parsed = registerWellbeingIndicatorSchema.parse({
      ...valid,
      notes: '  Calm week  ',
    });
    expect(parsed.notes).toBe('Calm week');
  });

  it.each([
    ['a value out of range', { scale: 'NUMERIC', value: 6 }],
    ['zero', { scale: 'NUMERIC', value: 0 }],
    ['a decimal', { scale: 'NUMERIC', value: 3.5 }],
    ['a number sent as text', { scale: 'NUMERIC', value: '3' }],
    ['a level on the NUMERIC scale', { scale: 'NUMERIC', value: 'HIGH' }],
    ['a number on the LEVEL scale', { scale: 'LEVEL', value: 2 }],
    ['an unknown level', { value: 'MODERATE' }],
    ['a lowercase level', { value: 'high' }],
    ['"no information" as a value', { value: 'NONE' }],
    ['a null value', { value: null }],
    ['an empty value', { value: '' }],
    ['an unknown scale', { scale: 'PERCENT' }],
    ['an unknown indicator', { indicator: 'SLEEP' }],
    ['the indicator name used before HU-12', { indicator: 'motivation' }],
    [
      'an indicator of the other dimension',
      { dimension: 'LIFE_PROJECT', indicator: 'PHYSICAL_HEALTH' },
    ],
    ['empty notes', { notes: '   ' }],
    ['notes over 1000 characters', { notes: 'a'.repeat(1001) }],
    ['control characters in the notes', { notes: 'text\u0000more' }],
    ['an extra field', { riskLevel: 'HIGH' }],
    ['a protected field', { registeredById: 'someone-else' }],
  ])('rejects %s', (_case, change) => {
    expect(
      registerWellbeingIndicatorSchema.safeParse({ ...valid, ...change })
        .success,
    ).toBe(false);
  });

  it('rejects a body without dimension, indicator, scale or value', () => {
    for (const field of ['dimension', 'indicator', 'scale', 'value']) {
      const body: Record<string, unknown> = { ...valid };
      delete body[field];
      expect(registerWellbeingIndicatorSchema.safeParse(body).success).toBe(
        false,
      );
    }
  });
});

describe('correctWellbeingIndicatorSchema', () => {
  it('accepts a new value, new notes, removing the notes, and a reason', () => {
    for (const body of [
      { scale: 'NUMERIC', value: 2 },
      { notes: 'Updated after the interview' },
      { notes: null },
      { scale: 'LEVEL', value: 'LOW', reason: 'DATA_ENTRY_ERROR' },
    ]) {
      expect(correctWellbeingIndicatorSchema.safeParse(body).success).toBe(
        true,
      );
    }
  });

  it.each([
    ['an empty body', {}],
    ['only a reason', { reason: 'No change' }],
    ['a value without scale', { value: 3 }],
    ['a scale without value', { scale: 'LEVEL' }],
    ['a value out of its scale', { scale: 'LEVEL', value: 4 }],
    ['moving the indicator', { notes: null, indicator: 'ACTION_PLAN' }],
    ['changing the dimension', { notes: null, dimension: 'LIFE_PROJECT' }],
    ['an empty reason', { notes: null, reason: ' ' }],
    [
      'a free-text reason',
      { notes: null, reason: 'The student told me about a diagnosis' },
    ],
    ['a lowercase reason code', { notes: null, reason: 'other' }],
  ])('rejects %s', (_case, body) => {
    expect(correctWellbeingIndicatorSchema.safeParse(body).success).toBe(false);
  });
});

describe('wellbeingHistoryQuerySchema', () => {
  it('reads dates in America/Bogota and applies the pagination defaults', () => {
    const query = wellbeingHistoryQuerySchema.parse({
      from: '2027-02-01',
      to: '2027-02-28',
    });
    expect(query.from?.toISOString()).toBe('2027-02-01T05:00:00.000Z');
    expect(query.to?.toISOString()).toBe('2027-03-01T04:59:59.999Z');
    expect(query).toMatchObject({ page: 1, limit: 20 });
  });

  it.each([
    ['from after to', { from: '2027-03-01', to: '2027-02-01' }],
    ['a limit over 100', { limit: '101' }],
    ['an unknown indicator', { indicator: 'motivation' }],
    ['an unknown filter', { notes: 'x' }],
  ])('rejects %s', (_case, query) => {
    expect(wellbeingHistoryQuerySchema.safeParse(query).success).toBe(false);
  });
});
