import { Role } from '../../../src/common/enums/index.js';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuditService } from '../../../src/modules/audit/audit.service.js';
import { MailService } from '../../../src/modules/mail/mail.service.js';
import { PasswordRecoveryModule } from '../../../src/modules/password-recovery/password-recovery.module.js';
import { TestApi } from '../../helpers/test-api.js';

const sentLinks: string[] = [];
const auditedUsers: string[] = [];

@Global()
@Module({
  providers: [
    {
      provide: MailService,
      useValue: {
        sendPasswordRecoveryEmail: (
          _email: string,
          _name: string,
          url: string,
        ) => Promise.resolve(void sentLinks.push(url)),
      },
    },
    {
      provide: AuditService,
      useValue: {
        record: ({ userId }: { userId: string }) =>
          Promise.resolve(void auditedUsers.push(userId)),
      },
    },
  ],
  exports: [MailService, AuditService],
})
class FakeNotificationsModule {}

describe('Password recovery (e2e)', () => {
  const email = 'forgot@example.com';
  const newPassword = 'NewPassword#2027';
  let api: TestApi;

  const resetTokenFrom = (link: string): string =>
    link.split('/reset-password/')[1].split('?')[0];

  beforeAll(async () => {
    api = await TestApi.start([
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
      FakeNotificationsModule,
      PasswordRecoveryModule,
    ]);
    await api.createUser(email, Role.ADMIN);
  });

  beforeEach(() => {
    sentLinks.length = 0;
    auditedUsers.length = 0;
  });

  afterAll(() => api?.close());

  it('answers the same way whether or not the email exists', async () => {
    const known = await api
      .request()
      .post('/api/v1/auth/forgot-password')
      .send({ email: ` ${email.toUpperCase()} ` })
      .expect(200);
    const unknown = await api
      .request()
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@example.com' })
      .expect(200);

    expect(unknown.body).toEqual(known.body);
    expect(sentLinks).toHaveLength(1);
  });

  it('changes the password once with the emailed token', async () => {
    await api
      .request()
      .post('/api/v1/auth/forgot-password')
      .send({ email })
      .expect(200);
    const token = resetTokenFrom(sentLinks[0]);
    const reset = { token, newPassword };

    await api
      .request()
      .post('/api/v1/auth/reset-password')
      .send(reset)
      .expect(200);
    await api
      .request()
      .post('/api/v1/auth/reset-password')
      .send(reset)
      .expect(400);

    expect(auditedUsers).toHaveLength(1);
    await api.signIn(email, newPassword);
  });

  it('rejects invalid data', async () => {
    const failure = await api
      .request()
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'not-an-email' })
      .expect(400);
    expect(failure.body).toMatchObject({
      statusCode: 400,
      message: expect.anything(),
    });
    await api
      .request()
      .post('/api/v1/auth/reset-password')
      .send({ token: 'x', newPassword: 'short' })
      .expect(400);
    await api
      .request()
      .post('/api/v1/auth/reset-password')
      .send({ token: 'unknown', newPassword })
      .expect(400);
  });
});
