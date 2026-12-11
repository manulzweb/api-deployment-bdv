import { AuditInterceptor } from './audit.interceptor.js';

interface InterceptorWithSanitization {
  sanitizeData: (value: unknown, depth?: number) => unknown;
}

describe('AuditInterceptor.sanitizeData', () => {
  const interceptor = new AuditInterceptor(
    {} as never,
    {} as never,
    {} as never,
  );
  const sanitize = (value: unknown): unknown =>
    (interceptor as unknown as InterceptorWithSanitization).sanitizeData(value);

  it('redacts credentials and tokens recursively', () => {
    const input = {
      id: 'user-1',
      password: 'secret',
      profile: {
        name: 'Ana',
        passwordHash: '$2b$12$hash',
        refreshToken: 'refresh',
        token: 'token',
        tokenHash: 'hash',
        secret: 'shh',
      },
      sessions: [{ accessToken: 'abc' }, { token: 'def' }],
    };

    expect(sanitize(input)).toEqual({
      id: 'user-1',
      password: '[REDACTED]',
      profile: {
        name: 'Ana',
        passwordHash: '[REDACTED]',
        refreshToken: '[REDACTED]',
        token: '[REDACTED]',
        tokenHash: '[REDACTED]',
        secret: '[REDACTED]',
      },
      sessions: [
        { accessToken: '[REDACTED]' },
        { token: '[REDACTED]' },
      ],
    });
  });

  it('does not mutate the original object', () => {
    const input = { password: 'plain', nested: { token: 'abc' } };
    sanitize(input);

    expect(input.password).toBe('plain');
    expect(input.nested.token).toBe('abc');
  });

  it('converts Date to ISO and cuts circular references', () => {
    const input: Record<string, unknown> = {
      createdAt: new Date('2026-01-02T03:04:05.000Z'),
    };
    input.circular = input;

    expect(sanitize(input)).toEqual({
      createdAt: '2026-01-02T03:04:05.000Z',
      circular: '[CIRCULAR]',
    });
  });

  it('redacts binaries', () => {
    expect(sanitize(Buffer.from('content'))).toBe('[BINARY_REDACTED]');
  });
});
