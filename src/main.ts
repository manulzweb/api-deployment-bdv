// src/main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { createOpenApiDocument } from './app.setup.js';

async function bootstrap() {
  // bodyParser: false — exigido por @thallesp/nestjs-better-auth: la librería
  // instala su propio parser JSON (omitiendo /api/auth) para que Better Auth
  // procese el body crudo de sus endpoints.
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  // Set security headers and retain the frontend origin used by Better Auth.
  app.use(helmet({ contentSecurityPolicy: false }));
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true,
  });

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
  await app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0');
}
bootstrap().catch((error: unknown) => {
  console.error('Application startup failed', error);
  process.exitCode = 1;
});
