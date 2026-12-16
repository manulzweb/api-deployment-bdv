import { describe, expect, it } from 'vitest';
import { isLocalDevOrigin } from './dev-origins.js';

describe('isLocalDevOrigin', () => {
  it.each([
    'http://localhost',
    'http://localhost:3001',
    'http://localhost:5173',
    'http://127.0.0.1:8080',
  ])('accepts %s', (origin) => {
    expect(isLocalDevOrigin(origin)).toBe(true);
  });

  it.each([
    'http://evil.com',
    'http://localhost.evil.com',
    'http://localhost:3001.evil.com',
    'https://localhost:3001',
    'http://192.168.1.10:3000',
  ])('rejects %s', (origin) => {
    expect(isLocalDevOrigin(origin)).toBe(false);
  });
});
