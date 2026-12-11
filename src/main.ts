// src/main.ts

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import { configureApp, configureSecurity } from './app.setup.js';
import { montarBetterAuth } from './auth/index.js';
import { swaggerConfig } from './common/swagger/swagger-config.js';

async function bootstrap() {
  // better-auth lee el body crudo: montarBetterAuth vuelve a poner los parsers.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  const configService = app.get(ConfigService);
  configureSecurity(app, configService);
  montarBetterAuth(app, { configureCors: false });
  configureApp(app);

  swaggerConfig(app);

  const port = configService.get<number>('port');

  await app.listen(port!);
}
await bootstrap();
