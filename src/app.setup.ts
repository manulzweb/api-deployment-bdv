// src/app.setup.ts

import { createHmac, randomUUID } from 'node:crypto';
import {
  RequestMethod,
  StandardSchemaValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import { doubleCsrf } from 'csrf-csrf';
import helmet from 'helmet';

const INVALID_CSRF_TOKEN = 'INVALID_CSRF_TOKEN';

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
 */
export function configureApp(app: NestExpressApplication): void {
  // Keep the health check outside the API prefix.
  app.setGlobalPrefix('api', {
    exclude: [{ path: 'health', method: RequestMethod.GET }, ...authRoutes],
  });

  // Version routes in the URL, using v1 by default.
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  // Validate every parameter that declares a Zod schema.
  app.useGlobalPipes(new StandardSchemaValidationPipe());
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
  const production = config.get('NODE_ENV') === 'production';
  const cookieSecret =
    config.get<string>('COOKIE_SECRET') ??
    createHmac('sha256', config.getOrThrow<string>('BETTER_AUTH_SECRET'))
      .update('csrf-cookie-signing')
      .digest('hex');
  const origins = config
    .get<string>('TRUSTED_ORIGINS', '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (cookieSecret.length < 32)
    throw new Error('COOKIE_SECRET must contain at least 32 characters');

  if (production && !origins.length)
    throw new Error('TRUSTED_ORIGINS is required in production');

  if (origins.includes('*'))
    throw new Error('Wildcard CORS origins are not allowed');

  // Set security headers with Helmet.
  app.use(
    helmet({
      contentSecurityPolicy: production ? undefined : false,
      strictTransportSecurity: production
        ? { maxAge: 31536000, includeSubDomains: true }
        : false,
    }),
  );

  // Allow credentialed requests from configured origins.
  app.enableCors({
    origin: origins,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-CSRF-Token',
      'X-API-Key',
    ],
    maxAge: 600,
    optionsSuccessStatus: 204,
  });

  // Read and verify signed cookies with cookie-parser.
  app.use(cookieParser(cookieSecret));

  configureCsrf(app, production, cookieSecret);
}

/**
 * Protects requests with double-submit CSRF tokens (csrf-csrf) and sends a
 * JSON response for invalid tokens.
 *
 * Each browser gets a random identifier in a signed, httpOnly cookie. The CSRF
 * token is an HMAC tied to that identifier, so a token from another browser is
 * rejected.
 *
 * @param app - NestJS application that receives the middleware.
 * @param production - Whether to require secure cookies and use the host prefix.
 * @param secret - Secret used to sign the CSRF tokens.
 */
function configureCsrf(
  app: NestExpressApplication,
  production: boolean,
  secret: string,
): void {
  const cookieOptions = {
    httpOnly: true,
    secure: production,
    sameSite: 'lax',
    path: '/',
  } as const;
  const clientIdCookie = production ? '__Host-csrf_client' : 'csrf_client';

  // Give every browser a stable identifier to bind its CSRF tokens to.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const cookies = req.signedCookies as Record<string, string | false>;
    if (!cookies[clientIdCookie]) {
      const clientId = randomUUID();
      res.cookie(clientIdCookie, clientId, { ...cookieOptions, signed: true });
      cookies[clientIdCookie] = clientId;
    }
    next();
  });

  const { doubleCsrfProtection, generateCsrfToken } = doubleCsrf({
    getSecret: () => secret,
    getSessionIdentifier: (req) =>
      String((req.signedCookies as Record<string, string>)[clientIdCookie]),
    cookieName: production ? '__Host-csrf_token' : 'csrf_token',
    cookieOptions,
    getCsrfTokenFromRequest: (req) => req.get('X-CSRF-Token'),
    errorConfig: {
      statusCode: 403,
      code: INVALID_CSRF_TOKEN,
      message: 'Invalid or missing CSRF token',
    },
    // Read-only health checks and the auth routes need no token.
    // Better Auth handles origin validation for its own session routes.
    skipCsrfProtection: (req) => isHealthCheck(req) || isAuthRoute(req),
  });

  app.use(doubleCsrfProtection);

  // Issue a token tied to this browser for subsequent writes.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || req.path !== '/api/csrf-token') return next();

    res.setHeader('Cache-Control', 'no-store');
    res.json({ csrfToken: generateCsrfToken(req, res) });
  });

  // Return a JSON 403 for invalid CSRF tokens.
  app.use(
    (
      error: Error & { code?: string },
      _req: Request,
      res: Response,
      next: NextFunction,
    ) => {
      if (error.code !== INVALID_CSRF_TOKEN) return next(error);

      return res.status(403).json({
        statusCode: 403,
        code: INVALID_CSRF_TOKEN,
        message: 'Invalid or missing CSRF token',
      });
    },
  );
}

function isHealthCheck(req: Request): boolean {
  return req.path === '/health' && ['GET', 'HEAD'].includes(req.method);
}

function isAuthRoute(req: Request): boolean {
  return (
    req.path.startsWith('/api/auth/') ||
    authRoutes.some(
      ({ path, method }) =>
        req.path === `/${path}` && req.method === RequestMethod[method],
    )
  );
}
