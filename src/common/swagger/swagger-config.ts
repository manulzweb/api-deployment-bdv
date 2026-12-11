import { INestApplication } from '@nestjs/common';
import {
  SwaggerModule,
  DocumentBuilder,
  type OpenAPIObject,
} from '@nestjs/swagger';

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Beca de tu Vida API')
    .setDescription('API backend para la plataforma Beca de tu Vida.')
    .setVersion('1.0')
    .addServer('/')
    .addTag('auth', 'Rutas de autenticación y sesión')
    .addTag('Beneficiaries', 'Registro y administración de beneficiarios')
    .addTag('IES', 'Instituciones de educación superior')
    .addTag('Periodos Académicos', 'Periodos académicos y sus plazos por IES')
    .addTag('Audit', 'Bitácora de auditoría')
    .addBearerAuth()
    .build();
  return SwaggerModule.createDocument(app, config);
}

export function swaggerConfig(app: INestApplication): void {
  SwaggerModule.setup('api/docs', app, () => createOpenApiDocument(app));
}
