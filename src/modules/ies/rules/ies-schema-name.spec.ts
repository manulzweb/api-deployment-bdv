import { describe, expect, it } from 'vitest';
import { buildIesSchemaName } from './ies-schema-name.js';

describe('buildIesSchemaName', () => {
  it('normalizes accents and punctuation and adds a unique suffix', () => {
    expect(buildIesSchemaName('Universidad del Atlantico', 'a1b2c3')).toBe(
      'ies_universidad_del_atlantico_a1b2c3',
    );
  });

  it('falls back to a valid base for names without ASCII letters', () => {
    expect(buildIesSchemaName('---', '123abc')).toBe('ies_ies_123abc');
    expect(buildIesSchemaName('Universidad', '123abc')).toMatch(
      /^ies_[a-z0-9_]{2,40}$/,
    );
  });
});
