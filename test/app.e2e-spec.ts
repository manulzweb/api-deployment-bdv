// test/app.e2e-spec.ts

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { memoryAdapter } from 'better-auth/adapters/memory';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { montarBetterAuth } from '../src/auth/index.js';
import { leerAuthConfig } from '../src/auth/config/auth.config.js';
import { crearBetterAuth } from '../src/auth/config/better-auth.config.js';
import { BETTER_AUTH } from '../src/auth/constants/auth.tokens.js';

describe('Password recovery', () => {
  let app: INestApplication;

  beforeAll(async () => {
    // Better Auth opens a DB transaction per request: use an in-memory store
    // so the test does not need PostgreSQL.
    const auth = crearBetterAuth(
      leerAuthConfig(),
      memoryAdapter({
        user: [],
        session: [],
        account: [],
        verification: [],
        jwks: [],
        rateLimit: [],
      }),
    );
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(BETTER_AUTH)
      .useValue(auth)
      .compile();
    app = module.createNestApplication({ bodyParser: false });
    // Same mounting as main.ts: Better Auth serves /api/auth/*.
    montarBetterAuth(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('rejects a recovery request without an email address', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/request-password-reset')
      .send({})
      .expect(400);
  });
});
