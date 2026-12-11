// src/main.ts

import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import { configureApp, configureSecurity } from './app.setup.js';
import { mountBetterAuth } from './modules/auth/index.js';
import { swaggerConfig } from './common/swagger/swagger-config.js';

async function bootstrap() {
  // better-auth reads the raw body: mountBetterAuth adds the parsers back.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  const configService = app.get(ConfigService);
  configureSecurity(app, configService);
  mountBetterAuth(app, { configureCors: false });
  configureApp(app);

  if (configService.get('NODE_ENV') !== 'production') swaggerConfig(app);

  app.enableShutdownHooks();
  const port = configService.getOrThrow<number>('port');

  await app.listen(port, '0.0.0.0');
}
await bootstrap();
