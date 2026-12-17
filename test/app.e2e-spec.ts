import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { configureApp, configureSecurity } from '../src/app.setup.js';
import { mountBetterAuth } from '../src/modules/auth/index.js';

it('serves the session routes under /api/v1 without a CSRF token', async () => {
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = module.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  });
  try {
    configureSecurity(app, app.get(ConfigService));
    mountBetterAuth(app, { configureCors: false });
    configureApp(app);
    await app.init();
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    // The old unversioned path is gone: every route of the API is under /api/v1.
    await request(app.getHttpServer()).get('/auth/me').expect(404);
    // Signing in needs no CSRF token yet: a bad body answers 400, not 403.
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({})
      .expect(400);
  } finally {
    await app.close();
  }
});

it('sends a content security policy outside production, without the HTTPS upgrade', async () => {
  const module = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = module.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  });
  try {
    configureSecurity(app, app.get(ConfigService));
    configureApp(app);
    await app.init();
    const response = await request(app.getHttpServer()).get('/health');
    const policy = String(response.headers['content-security-policy']);
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("script-src 'self'");
    expect(policy).not.toContain('upgrade-insecure-requests');
  } finally {
    await app.close();
  }
});
