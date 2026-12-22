import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.schema.js';

const production = {
  NODE_ENV: 'production',
  FRONTEND_URL: 'https://app.example.com',
  BETTER_AUTH_SECRET: 'a'.repeat(40),
};

describe('validateEnv', () => {
  it('accepts a complete production environment and empty variables', () => {
    expect(() => validateEnv({ ...production, PORT: '' })).not.toThrow();
  });

  it.each([
    [{ ...production, FRONTEND_URL: '' }, 'FRONTEND_URL'],
    [
      {
        ...production,
        BETTER_AUTH_SECRET: 'development-auth-secret-do-not-use-in-production',
      },
      'BETTER_AUTH_SECRET',
    ],
    [{ ...production, TRUST_PROXY_HOPS: '-1' }, 'TRUST_PROXY_HOPS'],
  ])('rejects %o', (env, variable) => {
    expect(() => validateEnv(env)).toThrow(variable);
  });

  it('allows the example values outside production', () => {
    expect(() =>
      validateEnv({ REDIS_PASSWORD: 'redis_dev_password' }),
    ).not.toThrow();
  });
});
