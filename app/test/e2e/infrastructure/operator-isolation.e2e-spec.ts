import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { Role } from '../../../src/common/enums/index.js';
import { AuditService } from '../../../src/modules/audit/audit.service.js';
import { AcademicPeriodsModule } from '../../../src/modules/academic-periods/academic-periods.module.js';
import { IesModule } from '../../../src/modules/ies/ies.module.js';
import { MailService } from '../../../src/modules/mail/mail.service.js';
import { PasswordRecoveryModule } from '../../../src/modules/password-recovery/password-recovery.module.js';
import { UsersModule } from '../../../src/modules/users/users.module.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

@Global()
@Module({
  providers: [
    {
      provide: MailService,
      useValue: {
        sendPasswordRecoveryEmail: () => Promise.resolve(),
        sendAccountInvitationEmail: (
          _email: string,
          _name: string,
          url: string,
        ) => Promise.resolve(void invitationLinks.push(url)),
      },
    },
    { provide: AuditService, useValue: { record: () => Promise.resolve() } },
  ],
  exports: [MailService, AuditService],
})
class FakeNotificationsModule {}

const invitationLinks: string[] = [];
const OPERATOR_PASSWORD = 'OperatorPassword#2027';

interface UserResponse {
  id: string;
}

describe('Operator isolation (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  let iesA: string;
  let iesB: string;

  const createIes = async (name: string, taxId: string): Promise<string> => {
    const response = await admin.post('/ies', { name, taxId }).expect(201);
    return (response.body as UserResponse).id;
  };

  const createOperator = async (
    email: string,
    iesId: string,
  ): Promise<string> => {
    const response = await admin
      .post('/users', {
        email,
        name: 'Operator',
        role: Role.IES_OPERATOR,
        iesId,
      })
      .expect(201);
    return (response.body as UserResponse).id;
  };

  beforeAll(async () => {
    api = await TestApi.start([
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
      FakeNotificationsModule,
      PasswordRecoveryModule,
      IesModule,
      UsersModule,
      AcademicPeriodsModule,
    ]);
    admin = await api.signInAs(Role.ADMIN);
    await api.signInAs(Role.ADMIN);
    iesA = await createIes('Operator University A', '910000001-1');
    iesB = await createIes('Operator University B', '910000002-2');
  });

  afterAll(() => api?.close());

  it('restricts operators and uses the current database scope for an existing token', async () => {
    const operatorId = await createOperator('operator.a@example.com', iesA);
    await createOperator('operator.b@example.com', iesB);
    const invitationToken = new URL(invitationLinks[0]).searchParams.get(
      'token',
    );
    await api
      .request()
      .post('/api/v1/auth/reset-password')
      .send({ token: invitationToken, newPassword: OPERATOR_PASSWORD })
      .expect(200);
    const operator = await api.signIn(
      'operator.a@example.com',
      OPERATOR_PASSWORD,
    );

    await operator.get('/users').expect(403);
    await operator.patch('/users/unknown', { name: 'Blocked' }).expect(403);
    await operator
      .post('/ies', { name: 'Blocked', taxId: '910000003-3' })
      .expect(403);
    await operator.patch(`/ies/${iesA}`, { name: 'Blocked' }).expect(403);
    await operator
      .post('/academic-periods', {
        code: '2027-08',
        startDate: '2027-08-01',
        endDate: '2027-12-10',
        gradeDeadline: '2027-12-15',
      })
      .expect(403);
    const period = await admin
      .post('/academic-periods', {
        code: '2027-08',
        startDate: '2027-08-01',
        endDate: '2027-12-10',
        gradeDeadline: '2027-12-15',
      })
      .expect(201);
    await operator
      .post(`/academic-periods/${(period.body as UserResponse).id}/open`)
      .expect(403);

    await admin
      .patch(`/users/${operatorId}`, {
        iesId: iesB,
        reason: 'Reassigned to another IES',
      })
      .expect(200);

    await operator.get(`/ies/${iesB}`).expect(200);
    await operator.get(`/ies/${iesA}`).expect(404);

    await admin
      .patch(`/users/${operatorId}/status`, {
        status: 'INACTIVE',
        reason: 'Contract ended',
      })
      .expect(200);
    await operator.get(`/ies/${iesB}`).expect(401);
  });
});
