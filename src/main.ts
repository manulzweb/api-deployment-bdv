// src/main.ts

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp, configureSecurity, setupSwagger } from './app.setup.js';

/**
 * Configures the NestJS application, starts its HTTP listener, and enables shutdown hooks.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');
  const port = Number(config.get('PORT', 3000));

  // Register security headers, CORS, signed cookies, and CSRF protection.
  configureSecurity(app, config);
  // Configure the API prefix, versioning, and DTO validation.
  configureApp(app);

  // Enable Swagger UI outside production.
  const swaggerEnabled = setupSwagger(app, config);

  app.enableShutdownHooks();

  await app.listen(port, '0.0.0.0');

  logger.log(`Server running on port ${port}`);
  logger.log(`Environment: ${config.get('NODE_ENV', 'development')}`);
  logger.log('API: /api/v1');

  if (swaggerEnabled) {
    logger.log('Swagger: /api/docs');
  }
}

bootstrap().catch((error: unknown) => {
  const logger = new Logger('Bootstrap');
  logger.error(
    'Application startup failed',
    error instanceof Error ? error.stack : String(error),
  );
  process.exit(1);
});
