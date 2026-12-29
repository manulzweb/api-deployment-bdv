import { z } from 'zod';

/** Values published in .env.example: fine on a laptop, never in production. */
const PUBLIC_VALUES = [
  'do-not-use-in-production',
  'bdv_dev_password',
  'bdv_app_dev_password',
  'redis_dev_password',
  'Password123!',
  // Test keys of the captcha providers: they accept any answer.
  '1x0000000000000000000000000000000AA',
  '6LeIxAcT',
  '0x0000000000000000000000000000000000000000',
];
const SECRETS = [
  'BETTER_AUTH_SECRET',
  'COOKIE_SECRET',
  'DATABASE_URL',
  'DB_APP_PASSWORD',
  'REDIS_PASSWORD',
  'REDIS_CACHE_URL',
  'REDIS_SECURITY_URL',
  'SMTP_PASS',
  'CAPTCHA_SECRET_KEY',
] as const;

const positive = z.coerce.number().int().positive().optional();

const envSchema = z
  .looseObject({
    NODE_ENV: z.enum(['development', 'test', 'production']).optional(),
    PORT: positive,
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).optional(),
    DB_POOL_MAX: positive,
    AUTH_DB_POOL_MAX: positive,
    LOGIN_MAX_FAILURES_PER_EMAIL: positive,
    LOGIN_IP_FAILURES_BEFORE_DELAY: positive,
    LOGIN_MAX_REQUESTS_PER_IP: positive,
    RATE_LIMIT_USER_PER_MINUTE: positive,
    BETTER_AUTH_URL: z.url().optional(),
    FRONTEND_URL: z.url().optional(),
    REPORT_STORAGE_DIR: z.string().min(1).optional(),
    REDIS_CACHE_URL: z.url().optional(),
    REDIS_SECURITY_URL: z.url().optional(),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV !== 'production') return;
    const reject = (path: string, message: string) => {
      context.addIssue({ code: 'custom', path: [path], message });
    };
    if (!env.FRONTEND_URL) {
      reject('FRONTEND_URL', 'is required in production');
    }
    for (const name of SECRETS) {
      const value = String(env[name] ?? '');
      if (PUBLIC_VALUES.some((known) => value.includes(known))) {
        reject(name, 'uses a value that is public');
      }
    }
  });

/** Stops the start on an invalid environment; names the variable, never its value. */
export function validateEnv(
  env: Record<string, unknown>,
): Record<string, unknown> {
  // An empty variable, as docker compose writes an unset one, counts as missing.
  const set = Object.fromEntries(
    Object.entries(env).filter(([, value]) => value !== ''),
  );
  const result = envSchema.safeParse(set);
  if (result.success) return env;

  const problems = result.error.issues.map(
    (issue) => `${issue.path.join('.')}: ${issue.message}`,
  );
  throw new Error(`Invalid environment. ${problems.join('; ')}`);
}
