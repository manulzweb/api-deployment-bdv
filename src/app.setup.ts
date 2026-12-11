// src/app.setup.ts

import type { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  SwaggerModule,
  type OpenAPIObject,
} from '@nestjs/swagger';
import type { BetterAuth } from './auth/config/better-auth.config.js';
import { BETTER_AUTH } from './auth/constants/auth.tokens.js';

/**
 * Builds the contract for NestJS and the Better Auth password reset routes.
 *
 * @param app - Application whose controllers are included in the contract.
 */
export async function createOpenApiDocument(
  app: INestApplication,
): Promise<OpenAPIObject> {
  const config = new DocumentBuilder()
    .setTitle('Beca de tu Vida API')
    .setDescription('API backend para la plataforma Beca de tu Vida.')
    .addServer('/')
    .addTag('Autenticación (Better Auth)', 'Recuperación de contraseña')
    .addTag('Audit', 'Consulta de registros de auditoría')
    .addTag('auth', 'Sesión, JWT y recuperación de contraseña (HU-23 / HU-24)')
    .addTag('status', 'Estado de la API')
    .setVersion('1.0')
    .addBearerAuth()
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
  // Instance created by AuthModule (HU-23) and mounted by montarBetterAuth().
  const auth = app.get<BetterAuth>(BETTER_AUTH);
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
      ...document.paths[prefixedPath],
      ...taggedOperations,
    };
  }
  document.components = document.components ?? {};
  document.components.securitySchemes = {
    ...authOpenApi.components?.securitySchemes,
    ...document.components.securitySchemes,
  } as typeof document.components.securitySchemes;

  return document;
}
