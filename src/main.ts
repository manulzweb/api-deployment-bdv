import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const config = new DocumentBuilder()
    .setTitle('Beca de tu Vida - API')
    .setDescription(
      'API de configuración maestra y seguimiento académico del programa Beca de tu Vida',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('Periodos Académicos')
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, documentFactory);

  await app.listen(process.env.PORT ?? 3002);
}
await bootstrap();
