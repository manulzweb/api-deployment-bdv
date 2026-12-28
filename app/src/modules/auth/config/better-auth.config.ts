import {
  APIError,
  betterAuth,
  type BetterAuthOptions,
  type GenericEndpointContext,
} from 'better-auth';
import { createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { SessionChangeHooks } from './session-change-hooks.js';
import { captcha, jwt, openAPI } from 'better-auth/plugins';
import { CLIENT_IP_HEADER } from '../../../common/utils/client-ip.js';
import { LoginThrottle, type LoginAttempt } from './login-throttle.js';
import pg from 'pg';
import { poolLimits } from '../../../database/database-pool.js';
import { Role, UserStatus } from '../../../common/enums/index.js';
import type { AuthConfig } from './auth.config.js';
import { PasswordResetHooks, toResetUser } from './password-reset-hooks.js';
import { RESET_LINK_TTL_MINUTES } from '../../../config/password-reset.js';

/**
 * BETTER-AUTH CONFIGURATION
 *
 * better-auth handles:
 *   - login (POST /api/auth/sign-in/email) and logout,
 *   - storing sessions in the database,
 *   - issuing the signed JWT (GET /api/auth/token) and publishing its public
 *     key (GET /api/auth/jwks),
 *   - password recovery (POST /api/auth/request-password-reset and
 *     POST /api/auth/reset-password), with a short-lived, single-use token
 *     (RESET_LINK_TTL_MINUTES).
 *
 * It does NOT decide who can do what: the provider and the module policy do.
 *
 * @param database  Optional. Tests pass an in-memory database.
 * @param passwordReset  Receives the reset emails and the completed resets.
 */
export function createBetterAuth(
  config: AuthConfig,
  database?: BetterAuthOptions['database'],
  passwordReset = new PasswordResetHooks(),
  loginThrottle = new LoginThrottle(config.secret),
  sessionChanges = new SessionChangeHooks(),
) {
  return betterAuth({
    baseURL: config.baseURL,
    basePath: '/api/auth',
    secret: config.secret,
    database:
      database ??
      new pg.Pool({
        connectionString: config.databaseUrl,
        ...poolLimits(process.env.AUTH_DB_POOL_MAX),
      }),
    trustedOrigins: config.trustedOrigins,

    emailAndPassword: {
      enabled: true,
      // No self sign-up: nobody can create an account with an arbitrary role.
      disableSignUp: true,
      // A new password closes every session, also a stolen one.
      revokeSessionsOnPasswordReset: true,
      // The recovery link is short-lived and single-use.
      resetPasswordTokenExpiresIn: RESET_LINK_TTL_MINUTES * 60,
      sendResetPassword: ({ user, url }) =>
        passwordReset.sendResetPassword({ user: toResetUser(user), url }),
      onPasswordReset: ({ user }) =>
        passwordReset.onPasswordReset({ user: toResetUser(user) }),
    },

    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const attempt = loginAttempt(ctx);
        if (attempt) await loginThrottle.assertAllowed(attempt);
        const userId = await userLosingSessions(ctx);
        if (userId) await sessionChanges.changing(userId);
      }),
      after: createAuthMiddleware(async (ctx) => {
        const attempt = loginAttempt(ctx);
        if (!attempt) return;
        if (ctx.context.returned instanceof APIError) {
          loginThrottle.failed(attempt);
          return;
        }
        await loginThrottle.succeeded(attempt);
      }),
    },

    // The client IP comes only from the header the API itself sets.
    advanced: { ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] } },
    // LoginThrottle replaces the per-IP limit, which would block a whole campus.
    rateLimit: { customRules: { '/sign-in/email': false } },
    // Accounts are changed only by user management (HU-21).
    disabledPaths: ['/update-user'],

    databaseHooks: {
      session: {
        // Every session, whatever route creates it, belongs to an ACTIVE
        // account: an INACTIVE one can neither sign in nor use /api/auth/*.
        create: { before: (session, ctx) => assertActiveAccount(session, ctx) },
      },
    },

    session: {
      // No cache: every validation hits the database, so logout revokes access immediately.
      cookieCache: { enabled: false },
    },

    user: {
      additionalFields: {
        // `input: false` = no public endpoint can write these fields.
        // This prevents anyone from changing their own role from the browser.
        role: {
          type: 'string',
          required: true,
          defaultValue: Role.STUDENT,
          input: false,
        },
        // Only the user management module (HU-21) changes it, server side.
        status: {
          type: 'string',
          required: true,
          defaultValue: UserStatus.ACTIVE,
          input: false,
        },
        iesId: { type: 'string', required: false, input: false },
        studentId: { type: 'string', required: false, input: false },
      },
    },

    plugins: [
      jwt({
        // Signs with Ed25519 (EdDSA): private key in the DB, public key at /api/auth/jwks.
        jwks: { keyPairConfig: { alg: 'EdDSA', crv: 'Ed25519' } },
        jwt: {
          issuer: config.jwtIssuer,
          audience: config.jwtAudience,
          expirationTime: '10m',
          // The token ONLY carries the session id (`sub` = user id).
          // It deliberately does NOT carry the role: the role is always read from the DB.
          definePayload: ({ session }) => ({ sid: session.id }),
        },
      }),
      // Sign-in and password recovery through /api/auth/*. CaptchaVerifier
      // covers the same actions on /api/v1/auth.
      ...(config.captcha ? [captcha(config.captcha)] : []),
      // /api/auth/reference documents the auth routes: not in production.
      ...(process.env.NODE_ENV === 'production' ? [] : [openAPI()]),
    ],
  });
}

const SESSION_ENDING_PATHS = [
  '/sign-out',
  '/revoke-session',
  '/revoke-sessions',
  '/revoke-other-sessions',
  '/change-password',
];

/** The user whose sessions the route is about to end; null for any other route. */
async function userLosingSessions(
  ctx: GenericEndpointContext & { body?: unknown },
): Promise<string | null> {
  if (ctx.path === '/reset-password') {
    const token = (ctx.body as { token?: unknown } | undefined)?.token;
    if (typeof token !== 'string') return null;
    const found = await ctx.context.internalAdapter.findVerificationValue(
      `reset-password:${token}`,
    );
    return found?.value ?? null;
  }
  if (!SESSION_ENDING_PATHS.includes(ctx.path ?? '')) return null;
  const session = await getSessionFromCtx(ctx);
  return session?.user.id ?? null;
}

/** The account and IP of an email sign-in; null for any other route. */
function loginAttempt({
  path,
  body,
  headers,
}: {
  path?: string;
  body?: unknown;
  headers?: Headers;
}): LoginAttempt | null {
  const email = (body as { email?: unknown } | undefined)?.email;
  if (path !== '/sign-in/email' || typeof email !== 'string') return null;
  return { email, ip: headers?.get(CLIENT_IP_HEADER) ?? 'unknown' };
}

/**
 * Fails closed: a missing user, or a missing or unknown status, counts as
 * deactivated, as in AuthenticatedUserService.
 */
async function assertActiveAccount(
  { userId }: { userId: string },
  ctx: GenericEndpointContext | null,
): Promise<void> {
  const user = await ctx?.context.internalAdapter.findUserById(userId);
  const status = (user as { status?: unknown } | null | undefined)?.status;
  if (status !== UserStatus.ACTIVE) {
    throw APIError.fromStatus('UNAUTHORIZED', {
      message: 'The account is inactive.',
      code: 'ACCOUNT_INACTIVE',
    });
  }
}

/** better-auth instance type, used to inject it with @Inject(BETTER_AUTH). */
export type BetterAuth = ReturnType<typeof createBetterAuth>;
