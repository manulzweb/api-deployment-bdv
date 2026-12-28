import type {
  CloudflareTurnstileOptions,
  GoogleRecaptchaOptions,
  HCaptchaOptions,
} from 'better-auth/plugins';

export type CaptchaConfig =
  CloudflareTurnstileOptions | GoogleRecaptchaOptions | HCaptchaOptions;

const PROVIDERS = [
  'cloudflare-turnstile',
  'google-recaptcha',
  'hcaptcha',
] as const satisfies CaptchaConfig['provider'][];

/** The captcha is off without CAPTCHA_SECRET_KEY. */
export function readCaptchaConfig(
  env: NodeJS.ProcessEnv,
): CaptchaConfig | undefined {
  const secretKey = env.CAPTCHA_SECRET_KEY;
  if (!secretKey) {
    // A provider alone is a half-made configuration, not a decision to turn it off.
    if (!env.CAPTCHA_PROVIDER) return undefined;
    throw new Error('CAPTCHA_SECRET_KEY is required with CAPTCHA_PROVIDER');
  }

  const requested = env.CAPTCHA_PROVIDER || PROVIDERS[0];
  const provider = PROVIDERS.find((known) => known === requested);
  if (!provider) {
    throw new Error(`CAPTCHA_PROVIDER must be one of ${PROVIDERS.join(', ')}`);
  }
  return { provider, secretKey };
}
