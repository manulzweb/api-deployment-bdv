import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { Test } from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Role } from '../../../src/common/enums/index.js';
import { AuditService } from '../../../src/modules/audit/audit.service.js';
import { MailService } from '../../../src/modules/mail/mail.service.js';
import { PasswordRecoveryModule } from '../../../src/modules/password-recovery/password-recovery.module.js';
import { TestApi } from '../../helpers/test-api.js';

const SOLVED = 'solved-captcha';
const EMAIL = 'captcha@example.com';
const PASSWORD = 'ClaveSegura123';
const ORIGIN = 'http://localhost:3000';

const sentLinks: string[] = [];

@Global()
@Module({
  providers: [
    {
      provide: MailService,
      useValue: {
        sendPasswordRecoveryEmail: (_to: string, _name: string, url: string) =>
          Promise.resolve(void sentLinks.push(url)),
      },
    },
    { provide: AuditService, useValue: { record: () => Promise.resolve() } },
  ],
  exports: [MailService, AuditService],
})
class FakeNotificationsModule {}

/** Plays the captcha provider: only SOLVED is a valid answer. */
function startProvider(): Promise<Server> {
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: body.includes(SOLVED) }));
    });
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(server)),
  );
}

describe('Captcha (e2e)', () => {
  let provider: Server;
  let api: TestApi;

  const post = (path: string, body: object, answer?: string): Test => {
    const test = api.request().post(path).set('Origin', ORIGIN);
    if (answer) test.set('X-Captcha-Response', answer);
    return test.send(body);
  };
  const routes = [
    ['/api/v1/auth/login', { email: EMAIL, password: PASSWORD }],
    ['/api/auth/sign-in/email', { email: EMAIL, password: PASSWORD }],
    ['/api/v1/auth/forgot-password', { email: EMAIL }],
    ['/api/auth/request-password-reset', { email: EMAIL }],
  ] as const;

  beforeAll(async () => {
    provider = await startProvider();
    const { port } = provider.address() as AddressInfo;
    api = await TestApi.start(
      [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        FakeNotificationsModule,
        PasswordRecoveryModule,
      ],
      undefined,
      0,
      {
        provider: 'cloudflare-turnstile',
        secretKey: 'test-only',
        siteVerifyURLOverride: `http://127.0.0.1:${port}/`,
      },
    );
    await api.createUser(EMAIL, Role.ADMIN, undefined, PASSWORD);
  });

  beforeEach(() => {
    sentLinks.length = 0;
  });

  afterAll(async () => {
    await api?.close();
    if (provider.listening) {
      await new Promise((resolve) => provider.close(resolve));
    }
  });

  it.each(routes)('%s asks for the captcha', async (path, body) => {
    const missing = await post(path, body).expect(400);
    expect(missing.body.code).toBe('MISSING_RESPONSE');
    const wrong = await post(path, body, 'wrong').expect(403);
    expect(wrong.body.code).toBe('VERIFICATION_FAILED');
    expect(sentLinks).toHaveLength(0);
  });

  it.each(routes)('%s works with a solved captcha', async (path, body) => {
    await post(path, body, SOLVED).expect(200);
  });

  // Last one: it stops the provider.
  it('lets nobody in while the provider is down', async () => {
    provider.closeAllConnections();
    await new Promise((resolve) => provider.close(resolve));
    const res = await post(routes[0][0], routes[0][1], SOLVED).expect(503);
    expect(res.body.code).toBe('CAPTCHA_UNAVAILABLE');
    expect(res.headers['set-cookie']).toBeUndefined();
  });
});
