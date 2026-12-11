import { betterAuth, type BetterAuthOptions } from 'better-auth';
import { jwt, openAPI } from 'better-auth/plugins';
import pg from 'pg';
import { Rol } from '../constants/roles.constant.js';
import type { AuthConfig } from './auth.config.js';

/**
 * Password reset callbacks registered by NestJS on startup (see
 * AuthBridgeService). Better Auth is instantiated outside the DI container, so
 * the callbacks are resolved lazily through this registry.
 */
export interface PasswordResetCallbacks {
  sendResetPassword: (params: {
    user: { id: string; email: string; name: string };
    url: string;
    token: string;
  }) => Promise<void>;
  onPasswordReset: (params: {
    user: { id: string; email: string; name: string };
  }) => Promise<void>;
}

let passwordResetCallbacks: PasswordResetCallbacks | undefined;

/** Registers the mail and audit services used by Better Auth. */
export function registerPasswordResetCallbacks(
  callbacks: PasswordResetCallbacks,
): void {
  passwordResetCallbacks = callbacks;
}

/**
 * BETTER-AUTH CONFIGURATION
 *
 * better-auth handles:
 *   - login (POST /api/auth/sign-in/email) and logout,
 *   - storing sessions in the database,
 *   - issuing the signed JWT (GET /api/auth/token) and publishing its public
 *     key (GET /api/auth/jwks),
 *   - password recovery (POST /api/auth/request-password-reset and
 *     POST /api/auth/reset-password), with a single-use 15-minute token.
 *
 * It does NOT decide who can do what: the provider and the module policy do.
 *
 * @param database  Optional. Tests pass an in-memory database.
 */
export function crearBetterAuth(
  config: AuthConfig,
  database?: BetterAuthOptions['database'],
) {
  return betterAuth({
    baseURL: config.baseURL,
    basePath: '/api/auth',
    secret: config.secret,
    database: database ?? new pg.Pool({ connectionString: config.databaseUrl }),
    trustedOrigins: config.trustedOrigins,

    emailAndPassword: {
      enabled: true,
      // No self sign-up: nobody can create an account with an arbitrary role.
      disableSignUp: true,
      // The recovery link expires after 15 minutes and is single-use.
      resetPasswordTokenExpiresIn: 900,
      async sendResetPassword({ user, url, token }) {
        if (!passwordResetCallbacks) {
          throw new Error(
            'Password reset callbacks are not registered.',
          );
        }
        await passwordResetCallbacks.sendResetPassword({
          user: { id: user.id, email: user.email, name: user.name ?? 'User' },
          url,
          token,
        });
      },
      async onPasswordReset({ user }) {
        if (!passwordResetCallbacks) return;
        await passwordResetCallbacks.onPasswordReset({
          user: { id: user.id, email: user.email, name: user.name ?? 'User' },
        });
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
          defaultValue: Rol.ESTUDIANTE,
          input: false,
        },
        iesId: { type: 'string', required: false, input: false },
        estudianteId: { type: 'string', required: false, input: false },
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
      // Documents the Better Auth routes at /api/auth/reference.
      openAPI(),
    ],
  });
}

/** better-auth instance type, used to inject it with @Inject(BETTER_AUTH). */
export type BetterAuth = ReturnType<typeof crearBetterAuth>;
