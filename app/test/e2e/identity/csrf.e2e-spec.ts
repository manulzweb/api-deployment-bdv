import { Controller, Module, Post } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp, configureSecurity } from '../../../src/app.setup.js';

@Controller('echo')
class EchoController {
  @Post()
  echo(): { ok: true } {
    return { ok: true };
  }
}

@Module({
  imports: [ConfigModule.forRoot({ ignoreEnvFile: true })],
  controllers: [EchoController],
})
class CsrfTestModule {}

describe('CSRF protection', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [CsrfTestModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureSecurity(app, app.get(ConfigService));
    configureApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  const fetchToken = async (agent: ReturnType<typeof request.agent>) => {
    const response = await agent.get('/api/v1/csrf-token').expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    return (response.body as { csrfToken: string }).csrfToken;
  };

  it('accepts a write with the token issued to the same browser', async () => {
    const agent = request.agent(app.getHttpServer());
    const token = await fetchToken(agent);

    await agent
      .post('/api/v1/echo')
      .set('X-CSRF-Token', token)
      .expect(201, { ok: true });
  });

  it('rejects a write without a token', async () => {
    const agent = request.agent(app.getHttpServer());
    await fetchToken(agent);

    await agent.post('/api/v1/echo').expect(403, {
      statusCode: 403,
      code: 'INVALID_CSRF_TOKEN',
      message: 'Invalid or missing CSRF token',
    });
  });

  it('rejects a token issued to another browser', async () => {
    const victim = request.agent(app.getHttpServer());
    const attacker = request.agent(app.getHttpServer());
    await fetchToken(victim);
    const attackerToken = await fetchToken(attacker);

    await victim
      .post('/api/v1/echo')
      .set('X-CSRF-Token', attackerToken)
      .expect(403);
  });

  it('rejects a tampered token', async () => {
    const agent = request.agent(app.getHttpServer());
    const token = await fetchToken(agent);

    await agent
      .post('/api/v1/echo')
      .set('X-CSRF-Token', `${token.slice(0, -2)}xx`)
      .expect(403);
  });
});
