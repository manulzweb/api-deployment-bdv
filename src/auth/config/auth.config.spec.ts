// src/auth/config/auth.config.spec.ts

import { describe, expect, it } from 'vitest';
import { leerAuthConfig } from './auth.config.js';

const base = {
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
};

describe('leerAuthConfig', () => {
  it('usa BETTER_AUTH_URL sin slash final', () => {
    const config = leerAuthConfig({
      ...base,
      BETTER_AUTH_URL: 'https://api.example.com/',
    });
    expect(config.baseURL).toBe('https://api.example.com');
  });

  it('fuera de producción usa localhost y PORT si falta BETTER_AUTH_URL', () => {
    expect(leerAuthConfig({ ...base, PORT: '3002' }).baseURL).toBe(
      'http://localhost:3002',
    );
  });

  it('en producción exige BETTER_AUTH_URL', () => {
    expect(() => leerAuthConfig({ ...base, NODE_ENV: 'production' })).toThrow(
      'BETTER_AUTH_URL',
    );
  });
});
