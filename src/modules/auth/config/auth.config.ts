/**
 * Module settings, read from the environment. A missing required variable
 * stops the app on startup: failing early beats a misconfigured
 * authentication in production.
 */
export interface AuthConfig {
  /** Public URL of the backend, e.g. http://localhost:3002 */
  baseURL: string;
  /** Secret that signs the session cookies (32 characters or more). */
  secret: string;
  /** Postgres connection. */
  databaseUrl: string;
  /** Frontend URLs allowed to call the API (CORS). */
  trustedOrigins: string[];
  /** JWT issuer (`iss` claim). Defaults to baseURL. */
  jwtIssuer: string;
  /** JWT audience (`aud` claim). Defaults to baseURL. */
  jwtAudience: string;
}

export function readAuthConfig(
  env: NodeJS.ProcessEnv = process.env,
): AuthConfig {
  // Outside production (CI, test containers) a default is allowed; production
  // requires it so links never point to localhost.
  const baseURL = (
    env.NODE_ENV === 'production' || env.BETTER_AUTH_URL
      ? required(env, 'BETTER_AUTH_URL')
      : `http://localhost:${env.PORT ?? '3000'}`
  ).replace(/\/$/, '');
  const secret = required(env, 'BETTER_AUTH_SECRET');
  const databaseUrl = required(env, 'DATABASE_URL');

  if (secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET must be at least 32 characters long');
  }

  // Without TRUSTED_ORIGINS, FRONTEND_URL is used.
  const origins = env.TRUSTED_ORIGINS ?? env.FRONTEND_URL ?? '';

  return {
    baseURL,
    secret,
    databaseUrl,
    // No trailing slash: the browser's Origin header never has one.
    trustedOrigins: origins
      .split(',')
      .map((origin) => origin.trim().replace(/\/$/, ''))
      .filter((origin) => origin !== ''),
    jwtIssuer: env.JWT_ISSUER ?? baseURL,
    jwtAudience: env.JWT_AUDIENCE ?? baseURL,
  };
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}
