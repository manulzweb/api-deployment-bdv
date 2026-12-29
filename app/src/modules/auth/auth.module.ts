import { Module, type DynamicModule, type Provider } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { AuthController } from './controllers/auth.controller.js';
import { readAuthConfig, type AuthConfig } from './config/auth.config.js';
import {
  createBetterAuth,
  type BetterAuth,
} from './config/better-auth.config.js';
import { PasswordResetHooks } from './config/password-reset-hooks.js';
import { LoginThrottle } from './config/login-throttle.js';
import { SessionChangeHooks } from './config/session-change-hooks.js';
import { AuthRedisWiring } from './services/auth-redis-wiring.js';
import {
  AUTH_CONFIG,
  AUTH_DATABASE_POOL,
  BETTER_AUTH,
} from './constants/auth.tokens.js';
import { poolLimits, ResilientPool } from '../../database/database-pool.js';
import { AccessPolicy } from '../../common/guards/access.policy.js';
import { JwtSignatureProvider } from './providers/jwt-signature.provider.js';
import { SessionDao } from './dao/session.dao.js';
import { UserDao } from './dao/user.dao.js';
import { AuthenticatedUserService } from './services/authenticated-user.service.js';
import { CaptchaVerifier } from './services/captcha-verifier.service.js';
import { ScopeService } from './services/scope.service.js';

export interface AuthModuleOptions {
  /** Read from the environment by default. */
  config?: AuthConfig;
  /** better-auth on Postgres by default. Tests pass an in-memory one. */
  auth?: BetterAuth;
  /** The hooks given to `auth`, when passing a custom instance. */
  passwordResetHooks?: PasswordResetHooks;
}

/**
 * AUTHENTICATION AND AUTHORIZATION MODULE
 *
 * A request goes through these layers, in order:
 *
 *   1-2. providers/jwt-signature        Valid JWT signature, token not expired?   → 401
 *   3-4. services/authenticated-user    Session and user still in the database?  → 401
 *   5.   @RequirePermission()           Does its role (from the DB) allow it?    → 403
 *   6.   ScopeService                   Is the record in its IES or its own?     → 404
 *
 * Imported once, in AppModule: AuthModule.forRoot()
 */
@Module({})
export class AuthModule {
  static forRoot(options: AuthModuleOptions = {}): DynamicModule {
    const config = options.config ?? readAuthConfig();
    const passwordResetHooks =
      options.passwordResetHooks ?? new PasswordResetHooks();
    const loginThrottle = new LoginThrottle(config.secret);
    const sessionChanges = new SessionChangeHooks();
    // Built with the container, so each application opens and closes its own.
    const authProviders: Provider[] = options.auth
      ? [{ provide: BETTER_AUTH, useValue: options.auth }]
      : [
          {
            provide: AUTH_DATABASE_POOL,
            useFactory: () =>
              new ResilientPool('AuthDatabasePool', {
                connectionString: config.databaseUrl,
                ...poolLimits(process.env.AUTH_DB_POOL_MAX),
              }),
          },
          {
            provide: BETTER_AUTH,
            inject: [AUTH_DATABASE_POOL],
            useFactory: (pool: ResilientPool) =>
              createBetterAuth(
                config,
                pool,
                passwordResetHooks,
                loginThrottle,
                sessionChanges,
              ),
          },
        ];

    return {
      module: AuthModule,
      global: true, // other modules use ScopeService without importing it
      imports: [
        // ORDER matters: authentication (who are you?) before authorization.
        AuthenticationModule.forRoot({}),
        AuthorizationModule.forRoot(),
      ],
      // Session routes documented in Swagger (/auth/login, /auth/refresh, ...).
      controllers: [AuthController],
      providers: [
        // Configuration
        { provide: AUTH_CONFIG, useValue: config },
        ...authProviders,
        { provide: PasswordResetHooks, useValue: passwordResetHooks },
        { provide: LoginThrottle, useValue: loginThrottle },
        { provide: SessionChangeHooks, useValue: sessionChanges },
        AuthRedisWiring,
        CaptchaVerifier,
        // Data layer
        SessionDao,
        UserDao,
        // Security layers 1 to 4
        JwtSignatureProvider,
        AuthenticatedUserService,
        // Security layers 5 and 6
        AccessPolicy,
        ScopeService,
      ],
      exports: [
        AUTH_CONFIG,
        BETTER_AUTH,
        PasswordResetHooks,
        LoginThrottle,
        CaptchaVerifier,
        AccessPolicy,
        ScopeService,
      ],
    };
  }
}
