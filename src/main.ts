import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module.js';
import { montarBetterAuth } from './auth/index.js';
import { swaggerConfig } from './common/swagger/swagger-config.js';

async function bootstrap() {
  // better-auth lee el body crudo: montarBetterAuth vuelve a poner los parsers.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  montarBetterAuth(app);

  const configService = app.get(ConfigService);

  await swaggerConfig(app);

  const port = configService.get<number>('port');

  await app.listen(port!);
}
await bootstrap();
