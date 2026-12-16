import { describe, expect, it } from 'vitest';
import { readAuthConfig } from './auth.config.js';

const base = {
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
};

describe('readAuthConfig', () => {
  it('uses BETTER_AUTH_URL without a trailing slash', () => {
    const config = readAuthConfig({
      ...base,
      BETTER_AUTH_URL: 'https://api.example.com/',
    });
    expect(config.baseURL).toBe('https://api.example.com');
  });

  it('falls back to localhost and PORT outside production', () => {
    expect(readAuthConfig({ ...base, PORT: '3000' }).baseURL).toBe(
      'http://localhost:3000',
    );
  });

  it('trusts localhost on any port outside production', () => {
    const config = readAuthConfig({
      ...base,
      TRUSTED_ORIGINS: 'https://app.example.com/',
    });
    expect(config.trustedOrigins).toEqual([
      'https://app.example.com',
      'http://localhost',
      'http://localhost:*',
      'http://127.0.0.1',
      'http://127.0.0.1:*',
    ]);
  });

  it('trusts only the configured origins in production', () => {
    const config = readAuthConfig({
      ...base,
      NODE_ENV: 'production',
      BETTER_AUTH_URL: 'https://api.example.com',
      TRUSTED_ORIGINS: 'https://app.example.com',
    });
    expect(config.trustedOrigins).toEqual(['https://app.example.com']);
  });

  it('requires BETTER_AUTH_URL in production', () => {
    expect(() => readAuthConfig({ ...base, NODE_ENV: 'production' })).toThrow(
      'BETTER_AUTH_URL',
    );
  });
});
