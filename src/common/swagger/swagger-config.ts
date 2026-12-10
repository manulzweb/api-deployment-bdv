import { INestApplication } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

export async function swaggerConfig(app: INestApplication): Promise<void> {
  const config = new DocumentBuilder()
    .setTitle('Beca tu vida')
    .setDescription('Programa de Beca de tu vida')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, documentFactory);
}
