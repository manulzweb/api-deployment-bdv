// src/app.setup.ts

import { createHmac } from 'node:crypto';
import { RequestMethod, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import csurf from 'csurf';
import helmet from 'helmet';

const authRoutes = [
  { path: 'auth/login', method: RequestMethod.POST },
  { path: 'auth/refresh', method: RequestMethod.POST },
  { path: 'auth/logout', method: RequestMethod.POST },
  { path: 'auth/me', method: RequestMethod.GET },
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

  // Validate and transform request DTOs globally.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      transform: true,
      validationError: { target: false, value: false },
    }),
  );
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

  configureCsrf(app, production);
}

/**
 * Protects requests with CSRF tokens and sends a JSON response for invalid tokens.
 *
 * @param app - NestJS application that receives the middleware.
 * @param production - Whether to require secure cookies and use the host prefix.
 */
function configureCsrf(app: NestExpressApplication, production: boolean): void {
  // Read the CSRF token from the request header with csurf.
  const csrfProtection = csurf({
    cookie: {
      key: production ? '__Host-csrf_secret' : 'csrf_secret',
      httpOnly: true,
      secure: production,
      sameSite: 'lax',
      signed: true,
      path: '/',
    },
    value: (req: Request) => req.get('X-CSRF-Token') ?? '',
  });

  // Apply CSRF protection except to read-only health checks.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isHealthCheck =
      req.path === '/health' && ['GET', 'HEAD'].includes(req.method);

    // Better Auth handles origin validation for its own session routes.
    const isAuthRoute =
      req.path.startsWith('/api/auth/') ||
      authRoutes.some(
        ({ path, method }) =>
          req.path === `/${path}` && req.method === RequestMethod[method],
      );

    if (isHealthCheck || isAuthRoute) return next();

    return csrfProtection(req, res, next);
  });

  // Issue a token tied to the signed CSRF cookie for subsequent writes.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || req.path !== '/api/csrf-token') return next();

    res.setHeader('Cache-Control', 'no-store');
    res.json({ csrfToken: req.csrfToken() });
  });

  // Return a JSON 403 for invalid CSRF tokens.
  app.use(
    (
      error: Error & { code?: string },
      _req: Request,
      res: Response,
      next: NextFunction,
    ) => {
      if (error.code !== 'EBADCSRFTOKEN') return next(error);

      return res.status(403).json({
        statusCode: 403,
        code: 'INVALID_CSRF_TOKEN',
        message: 'Invalid or missing CSRF token',
      });
    },
  );
}
