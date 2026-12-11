// src/main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { createOpenApiDocument } from './app.setup.js';
import { montarBetterAuth } from './auth/index.js';

async function bootstrap() {
  // better-auth lee el body crudo: montarBetterAuth vuelve a poner los parsers.
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  // Security headers first, so they also cover the Better Auth routes.
  app.use(helmet({ contentSecurityPolicy: false }));

  // Mounts /api/auth/*, CORS (TRUSTED_ORIGINS / FRONTEND_URL) and body parsers.
  montarBetterAuth(app);

  // HU-24: validación estricta de los DTOs (whitelist + transform).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Elimina propiedades extra no declaradas en el DTO
      forbidNonWhitelisted: true, // Rechaza peticiones con campos sospechosos
      transform: true,
    }),
  );

  const document = await createOpenApiDocument(app);
  SwaggerModule.setup('api/docs', app, document);

  app.enableShutdownHooks();

  const port = app.get(ConfigService).get<number>('port') ?? 3000;
  await app.listen(port, '0.0.0.0');
}
bootstrap().catch((error: unknown) => {
  console.error('Application startup failed', error);
  process.exitCode = 1;
});
