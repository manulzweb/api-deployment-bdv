// src/app.setup.ts

import { RequestMethod, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import cookieParser from 'cookie-parser';
import csurf from 'csurf';
import helmet from 'helmet';

/**
 * Sets the API prefix and URI version, then registers global request validation.
 *
 * @param app - NestJS application to configure.
 */
export function configureApp(app: NestExpressApplication): void {
  // Preserve the existing health and beneficiary routes.
  app.setGlobalPrefix('api', {
    exclude: [
      { path: 'health', method: RequestMethod.GET },
      { path: 'beneficiaries', method: RequestMethod.ALL },
      { path: 'beneficiaries/:id', method: RequestMethod.ALL },
      { path: 'beneficiaries/:id/status', method: RequestMethod.PATCH },
    ],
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
  const cookieSecret = config.getOrThrow<string>('COOKIE_SECRET');
  const origins = config
    .get<string>('CORS_ORIGINS', '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (cookieSecret.length < 32)
    throw new Error('COOKIE_SECRET must contain at least 32 characters');

  if (production && !origins.length)
    throw new Error('CORS_ORIGINS is required in production');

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

    if (isHealthCheck) return next();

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

/**
 * Builds the OpenAPI contract from NestJS routes and Swagger metadata.
 *
 * @param app - NestJS application with routing and versioning configured.
 * @returns The contract shared by Swagger UI and the export script.
 */
export function createOpenApiDocument(
  app: NestExpressApplication,
): OpenAPIObject {
  // Describe the API and its authentication schemes in OpenAPI.
  const swaggerConfig = new DocumentBuilder()
    .setTitle('Beca de tu Vida API')
    .setDescription('API REST para la plataforma Beca de tu Vida.')
    .setVersion('1.0')
    .addServer('/')
    .addTag('status', 'Estado de la API')
    .addTag('Beneficiaries', 'Registro y administración de beneficiarios')
    .addBearerAuth()
    .addCookieAuth('access_token')
    .addApiKey(
      { type: 'apiKey', name: 'X-CSRF-Token', in: 'header' },
      'CSRF-Token',
    )
    .addApiKey({ type: 'apiKey', name: 'X-API-Key', in: 'header' }, 'API-Key')
    .build();

  return SwaggerModule.createDocument(app, swaggerConfig);
}

/**
 * Serves Swagger UI under the API prefix outside production.
 *
 * @param app - NestJS application that serves the documentation.
 * @param config - Runtime settings used to determine the environment.
 * @returns Whether Swagger UI was registered.
 */
export function setupSwagger(
  app: NestExpressApplication,
  config: ConfigService,
): boolean {
  if (config.get('NODE_ENV') === 'production') return false;

  // Serve the interactive Swagger UI at /api/docs.
  SwaggerModule.setup('api/docs', app, createOpenApiDocument(app), {
    customSiteTitle: 'Beca de tu Vida API',
    swaggerOptions: {
      persistAuthorization: false,
      withCredentials: true,
      displayRequestDuration: true,
      docExpansion: 'none',
    },
  });

  return true;
}
