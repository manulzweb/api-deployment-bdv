import { INestApplication } from '@nestjs/common';
import {
  SwaggerModule,
  DocumentBuilder,
  type OpenAPIObject,
} from '@nestjs/swagger';

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Beca tu vida')
    .setDescription('Programa de Beca de tu vida')
    .setVersion('1.0')
    .addServer('/')
    .addTag('auth', 'Rutas de autenticación y sesión')
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, config);
}

export function swaggerConfig(app: INestApplication): void {
  SwaggerModule.setup('api', app, () => createOpenApiDocument(app));
}
