import { describe, expect, it } from 'vitest';
import { sanitizeAuditValue } from './sanitize-audit-value.js';

describe('sanitizeAuditValue', () => {
  it('redacts credentials and tokens recursively', () => {
    const input = {
      id: 'user-1',
      password: 'secret',
      profile: {
        name: 'Ana',
        passwordHash: '$2b$12$hash',
        refreshToken: 'refresh',
        secret: 'shh',
      },
      sessions: [{ accessToken: 'abc' }, { token: 'def' }],
    };

    expect(sanitizeAuditValue(input)).toEqual({
      id: 'user-1',
      password: '[REDACTED]',
      profile: {
        name: 'Ana',
        passwordHash: '[REDACTED]',
        refreshToken: '[REDACTED]',
        secret: '[REDACTED]',
      },
      sessions: [{ accessToken: '[REDACTED]' }, { token: '[REDACTED]' }],
    });
  });

  it('does not mutate the original object', () => {
    const input = { password: 'plain', nested: { token: 'abc' } };
    sanitizeAuditValue(input);

    expect(input).toEqual({ password: 'plain', nested: { token: 'abc' } });
  });

  it('converts dates to ISO and cuts circular references', () => {
    const input: Record<string, unknown> = {
      createdAt: new Date('2026-01-02T03:04:05.000Z'),
    };
    input.circular = input;

    expect(sanitizeAuditValue(input)).toEqual({
      createdAt: '2026-01-02T03:04:05.000Z',
      circular: '[CIRCULAR]',
    });
  });

  it('redacts binaries and truncates long strings', () => {
    expect(sanitizeAuditValue(Buffer.from('content'))).toBe(
      '[BINARY_REDACTED]',
    );
    expect(sanitizeAuditValue('x'.repeat(10_001))).toMatch(/\[TRUNCATED\]$/);
  });
});
