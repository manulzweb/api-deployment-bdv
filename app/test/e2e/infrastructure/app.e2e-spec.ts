import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../../src/app.module.js';
import { configureApp, configureSecurity } from '../../../src/app.setup.js';
import { mountBetterAuth } from '../../../src/modules/auth/index.js';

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

describe('CORS', () => {
  async function corsApp(env: Record<string, string>) {
    // CORS answers the preflight itself, so no module or route is needed.
    const module = await Test.createTestingModule({}).compile();
    const app = module.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    });
    configureSecurity(
      app,
      new ConfigService({ COOKIE_SECRET: 'c'.repeat(32), ...env }),
    );
    await app.init();
    return app;
  }

  async function allowedOrigin(
    app: NestExpressApplication,
    origin: string,
  ): Promise<unknown> {
    const response = await request(app.getHttpServer())
      .options('/health')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'GET');
    return response.headers['access-control-allow-origin'];
  }

  it('accepts localhost and 127.0.0.1 on any port outside production', async () => {
    const app = await corsApp({ NODE_ENV: 'development' });
    try {
      expect(await allowedOrigin(app, 'http://localhost:3001')).toBe(
        'http://localhost:3001',
      );
      expect(await allowedOrigin(app, 'http://127.0.0.1:8080')).toBe(
        'http://127.0.0.1:8080',
      );
      expect(await allowedOrigin(app, 'http://evil.com')).toBeUndefined();
      expect(
        await allowedOrigin(app, 'http://localhost.evil.com'),
      ).toBeUndefined();
    } finally {
      await app.close();
    }
  });

  it('accepts only the configured origins in production', async () => {
    const app = await corsApp({
      NODE_ENV: 'production',
      TRUSTED_ORIGINS: 'https://app.example.com',
    });
    try {
      expect(await allowedOrigin(app, 'https://app.example.com')).toBe(
        'https://app.example.com',
      );
      expect(await allowedOrigin(app, 'http://localhost:3001')).toBeUndefined();
    } finally {
      await app.close();
    }
  });
});
