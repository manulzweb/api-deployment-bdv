// src/main.ts
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { auth } from './auth/auth.config.js';

async function bootstrap() {
  // bodyParser: false — exigido por @thallesp/nestjs-better-auth: la librería
  // instala su propio parser JSON (omitiendo /api/auth) para que Better Auth
  // procese el body crudo de sus endpoints.
  const app = await NestFactory.create(AppModule, { bodyParser: false });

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

  const config = new DocumentBuilder()
    .setTitle('Beca de tu Vida API')
    .setDescription('API backend')
    .setVersion('1.0')
    .build();
  const document = SwaggerModule.createDocument(app, config);

  // Fusiona SOLO los endpoints de restablecimiento de contraseña de Better
  // Auth (/api/auth/*, que no son controladores NestJS) en el Swagger de la
  // aplicación. El resto de rutas de Better Auth no se documenta aquí.
  const AUTH_TAG = 'Autenticación (Better Auth)';
  const PASSWORD_RESET_PATHS = new Set([
    '/request-password-reset',
    '/reset-password',
    '/reset-password/{token}',
  ]);
  const authOpenApi = await auth.api.generateOpenAPISchema();
  for (const [path, operations] of Object.entries(authOpenApi.paths ?? {})) {
    if (!PASSWORD_RESET_PATHS.has(path)) continue;
    const prefixedPath = `/api/auth${path.startsWith('/') ? path : `/${path}`}`;
    const taggedOperations = Object.fromEntries(
      Object.entries(operations as Record<string, unknown>).map(
        ([method, operation]) => [
          method,
          {
            ...(operation as Record<string, unknown>),
            tags: [AUTH_TAG],
          },
        ],
      ),
    );
    document.paths[prefixedPath] = {
      ...(document.paths[prefixedPath] ?? {}),
      ...taggedOperations,
    };
  }
  document.components = document.components ?? {};
  document.components.schemas = {
    ...(document.components.schemas ?? {}),
    ...(authOpenApi.components?.schemas ?? {}),
  };
  document.components.securitySchemes = {
    ...(authOpenApi.components?.securitySchemes ?? {}),
    ...(document.components.securitySchemes ?? {}),
  } as typeof document.components.securitySchemes;

  SwaggerModule.setup('api/docs', app, document);

  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
