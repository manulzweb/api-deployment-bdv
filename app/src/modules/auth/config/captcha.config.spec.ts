import { describe, expect, it } from 'vitest';
import { readCaptchaConfig } from './captcha.config.js';

describe('readCaptchaConfig', () => {
  it('is off without a secret key', () => {
    expect(readCaptchaConfig({})).toBeUndefined();
    expect(
      readCaptchaConfig({ CAPTCHA_SECRET_KEY: '', CAPTCHA_PROVIDER: '' }),
    ).toBeUndefined();
  });

  it('uses Turnstile unless another provider is chosen', () => {
    expect(readCaptchaConfig({ CAPTCHA_SECRET_KEY: 'key' })?.provider).toBe(
      'cloudflare-turnstile',
    );
    expect(
      readCaptchaConfig({
        CAPTCHA_SECRET_KEY: 'key',
        CAPTCHA_PROVIDER: 'hcaptcha',
      }),
    ).toEqual({ provider: 'hcaptcha', secretKey: 'key' });
  });

  it('rejects a provider without its key or an unknown one', () => {
    expect(() => readCaptchaConfig({ CAPTCHA_PROVIDER: 'hcaptcha' })).toThrow(
      'CAPTCHA_SECRET_KEY',
    );
    expect(() =>
      readCaptchaConfig({
        CAPTCHA_SECRET_KEY: 'key',
        CAPTCHA_PROVIDER: 'other',
      }),
    ).toThrow('CAPTCHA_PROVIDER');
  });
});
