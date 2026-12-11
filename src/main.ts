import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import { montarBetterAuth } from './auth/index.js';
import { swaggerConfig } from './common/swagger/swagger-config.js';

async function bootstrap() {
  // better-auth lee el body crudo: montarBetterAuth vuelve a poner los parsers.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  montarBetterAuth(app);

  // HU-24: validación estricta de los DTOs (whitelist + transform).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const configService = app.get(ConfigService);

  await swaggerConfig(app);

  const port = configService.get<number>('port');

  await app.listen(port!);
}
void bootstrap();
