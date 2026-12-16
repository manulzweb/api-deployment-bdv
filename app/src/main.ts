// src/main.ts

import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import { configureApp, configureSecurity } from './app.setup.js';
import { mountBetterAuth } from './modules/auth/index.js';
import { swaggerConfig } from './config/swagger.config.js';

async function bootstrap() {
  // better-auth reads the raw body: mountBetterAuth adds the parsers back.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  const configService = app.get(ConfigService);
  const production = configService.get('NODE_ENV') === 'production';
  // Structured logs in production, one JSON object per line.
  if (production) app.useLogger(new ConsoleLogger({ json: true }));
  configureSecurity(app, configService);
  mountBetterAuth(app, { configureCors: false });
  configureApp(app, Number(configService.get('TRUST_PROXY_HOPS') ?? 0));

  if (!production) swaggerConfig(app);

  app.enableShutdownHooks();
  const port = configService.getOrThrow<number>('port');

  await app.listen(port, '0.0.0.0');
  // Outlive the idle timeout of load balancers (60 s), or they reuse a socket
  // Node already closed and answer 502.
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}
await bootstrap();
