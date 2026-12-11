import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp, configureSecurity } from '../src/app.setup.js';
import { montarBetterAuth } from '../src/auth/index.js';

it('rejects access to the current user without authentication', async () => {
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = module.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  });
  try {
    configureSecurity(app, app.get(ConfigService));
    montarBetterAuth(app, { configureCors: false });
    configureApp(app);
    await app.init();
    await request(app.getHttpServer()).get('/auth/me').expect(401);
  } finally {
    await app.close();
  }
});
