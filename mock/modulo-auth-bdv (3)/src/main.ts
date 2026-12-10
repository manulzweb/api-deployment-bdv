import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { montarBetterAuth } from './auth/index.js';

async function bootstrap() {
  // better-auth lee el body crudo: montarBetterAuth vuelve a poner los parsers.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  montarBetterAuth(app);

  const config = new DocumentBuilder()
    .setTitle('Cats example')
    .setDescription('The cats API description')
    .setVersion('1.0')
    .addTag('cats')
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, documentFactory);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
