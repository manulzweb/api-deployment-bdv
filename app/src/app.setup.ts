// src/app.setup.ts

import { createHmac } from 'node:crypto';
import {
  type CorsOptions,
  RequestMethod,
  StandardSchemaValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { Request } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { INCOMPLETE_IES_HEADER } from './common/interceptors/incomplete-data.interceptor.js';
import { LocationHeaderInterceptor } from './common/interceptors/location-header.interceptor.js';
import { configureCsrf } from './config/csrf.js';
import { isLocalDevOrigin } from './config/dev-origins.js';

const MIN_SECRET_LENGTH = 32;
const API_V1 = '/api/v1';
const ONE_YEAR_IN_SECONDS = 31_536_000;

/** Auth routes of our own API: they create the session, so they need no CSRF token. */
const authRoutes = [
  { path: 'auth/login', method: RequestMethod.POST },
  { path: 'auth/refresh', method: RequestMethod.POST },
  { path: 'auth/logout', method: RequestMethod.POST },
  { path: 'auth/me', method: RequestMethod.GET },
  { path: 'auth/forgot-password', method: RequestMethod.POST },
  { path: 'auth/reset-password', method: RequestMethod.POST },
];

/**
 * Sets the API prefix and URI version, then registers global request validation.
 *
 * @param app - NestJS application to configure.
 * @param proxyHops - Trusted hops on the only path to the application.
 */
export function configureApp(app: NestExpressApplication, proxyHops = 0): void {
  if (!Number.isSafeInteger(proxyHops) || proxyHops < 0) {
    throw new Error('TRUST_PROXY_HOPS must be a non-negative integer.');
  }
  app.set('trust proxy', proxyHops);

  // Every route lives under /api/v1 except the health check, which load
  // balancers and Docker call without knowing the API version.
  app.setGlobalPrefix('api', {
    exclude: [
      { path: 'health', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
    ],
  });

  // Version routes in the URL, using v1 by default.
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  // Validate every parameter that declares a Zod schema.
  app.useGlobalPipes(new StandardSchemaValidationPipe());

  // Point every creation (201) at the new resource.
  app.useGlobalInterceptors(new LocationHeaderInterceptor());
}

/**
 * Applies security headers, CORS, signed cookies, and CSRF protection.
 *
 * @param app - NestJS application that receives the middleware.
 * @param config - Runtime settings for the environment, cookie secret, and origins.
 * @throws If the cookie secret or the CORS settings are invalid.
 */
export function configureSecurity(
  app: NestExpressApplication,
  config: ConfigService,
): void {
  const { production, cookieSecret, origins } = readSecuritySettings(config);

  app.use(securityHeaders(production));
  app.enableCors(corsOptions(origins, production));
  app.use(cookieParser(cookieSecret));
  configureCsrf(app, {
    production,
    secret: cookieSecret,
    // Read-only health checks and the auth routes need no token.
    // Better Auth handles origin validation for its own session routes.
    skip: (req) => isHealthCheck(req) || isAuthRoute(req),
  });
}

interface SecuritySettings {
  production: boolean;
  cookieSecret: string;
  origins: string[];
}

/** Reads the security settings and rejects unsafe ones before startup. */
function readSecuritySettings(config: ConfigService): SecuritySettings {
  const production = config.get('NODE_ENV') === 'production';
  const cookieSecret = readCookieSecret(config);
  const origins = readTrustedOrigins(config);

  if (cookieSecret.length < MIN_SECRET_LENGTH)
    throw new Error(
      `COOKIE_SECRET must contain at least ${MIN_SECRET_LENGTH} characters`,
    );
  if (production && !origins.length)
    throw new Error('TRUSTED_ORIGINS is required in production');
  if (origins.includes('*'))
    throw new Error('Wildcard CORS origins are not allowed');

  return { production, cookieSecret, origins };
}

/** COOKIE_SECRET, or a key derived from BETTER_AUTH_SECRET when it is missing. */
function readCookieSecret(config: ConfigService): string {
  return (
    config.get<string>('COOKIE_SECRET') ??
    createHmac('sha256', config.getOrThrow<string>('BETTER_AUTH_SECRET'))
      .update('csrf-cookie-signing')
      .digest('hex')
  );
}

function readTrustedOrigins(config: ConfigService): string[] {
  return config
    .get<string>('TRUSTED_ORIGINS', '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Helmet headers. The content security policy is always on (Swagger UI works
 * with it). Outside production the app runs over plain HTTP, so it neither
 * asks browsers to upgrade requests to HTTPS nor sends strict transport security.
 */
function securityHeaders(production: boolean) {
  return helmet({
    contentSecurityPolicy: {
      directives: { upgradeInsecureRequests: production ? [] : null },
    },
    strictTransportSecurity: production
      ? { maxAge: ONE_YEAR_IN_SECONDS, includeSubDomains: true }
      : false,
  });
}

/**
 * Credentialed requests only from the configured origins. Outside production,
 * also from localhost and 127.0.0.1 on any port.
 */
function corsOptions(origins: string[], production: boolean): CorsOptions {
  return {
    origin: production
      ? origins
      : (origin, callback) => {
          callback(
            null,
            !origin || origins.includes(origin) || isLocalDevOrigin(origin),
          );
        },
    credentials: true,
    // The browser can read the file name of a download, the URL of a new resource
    // and the IES whose data is missing from the answer.
    exposedHeaders: ['Content-Disposition', 'Location', INCOMPLETE_IES_HEADER],
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'X-Captcha-Response',
      'X-API-Key',
      'Idempotency-Key',
    ],
    maxAge: 600,
    optionsSuccessStatus: 204,
  };
}

function isHealthCheck(req: Request): boolean {
  return req.path === '/health' && ['GET', 'HEAD'].includes(req.method);
}

function isAuthRoute(req: Request): boolean {
  return (
    // better-auth's own routes (sign-in, token, jwks, links sent by email).
    req.path.startsWith('/api/auth/') ||
    authRoutes.some(
      ({ path, method }) =>
        req.path === `${API_V1}/${path}` &&
        req.method === RequestMethod[method],
    )
  );
}
