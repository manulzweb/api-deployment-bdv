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
    expect(readAuthConfig({ ...base, PORT: '3002' }).baseURL).toBe(
      'http://localhost:3002',
    );
  });

  it('requires BETTER_AUTH_URL in production', () => {
    expect(() => readAuthConfig({ ...base, NODE_ENV: 'production' })).toThrow(
      'BETTER_AUTH_URL',
    );
  });
});
