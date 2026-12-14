import { ConfigModule } from '@nestjs/config';
import { Global, Module } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Role } from '../src/common/enums/index.js';
import { AuditService } from '../src/modules/audit/audit.service.js';
import { IesModule } from '../src/modules/ies/ies.module.js';
import { MailService } from '../src/modules/mail/mail.service.js';
import { PasswordRecoveryModule } from '../src/modules/password-recovery/password-recovery.module.js';
import { UsersModule } from '../src/modules/users/users.module.js';
import { TestApi, type ApiSession } from './support/test-api.js';

const sentLinks: string[] = [];

@Global()
@Module({
  providers: [
    {
      provide: MailService,
      useValue: {
        sendPasswordRecoveryEmail: (_e: string, _n: string, url: string) =>
          Promise.resolve(void sentLinks.push(url)),
      },
    },
    { provide: AuditService, useValue: { record: () => Promise.resolve() } },
  ],
  exports: [MailService, AuditService],
})
class FakeNotificationsModule {}

interface UserBody {
  id: string;
  email: string;
  role: string;
  status: string;
  iesId: string | null;
}

describe('Users (e2e)', () => {
  let api: TestApi;
  let admin: ApiSession;
  let iesId: string;

  const createUser = (body: object) => admin.post('/users', body);
  const idOf = (response: { body: unknown }) => (response.body as UserBody).id;
  const idByEmail = async (email: string): Promise<string> => {
    const list = await admin
      .get(`/users?search=${encodeURIComponent(email)}`)
      .expect(200);
    return (list.body as { data: UserBody[] }).data[0]?.id ?? '';
  };

  beforeAll(async () => {
    api = await TestApi.start([
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
      FakeNotificationsModule,
      PasswordRecoveryModule,
      IesModule,
      UsersModule,
    ]);
    admin = await api.signInAs(Role.ADMIN);
    // A second active administrator, so the last-administrator rule does not interfere.
    await api.signInAs(Role.ADMIN);
    const ies = await admin
      .post('/ies', { name: 'Test University', taxId: '890000001-1' })
      .expect(201);
    iesId = idOf(ies);
  });

  beforeEach(() => {
    sentLinks.length = 0;
  });

  afterAll(() => api?.close());

  describe('access by role (RBAC)', () => {
    it('answers 401 without a token', async () => {
      await api.anonymous().get('/users').expect(401);
    });

    it.each([Role.SUPERVISOR, Role.STUDENT])(
      'answers 403 to %s',
      async (role) => {
        const session = await api.signInAs(
          role,
          undefined,
          role === Role.STUDENT ? 'student-1' : undefined,
        );
        await session.get('/users').expect(403);
        await session
          .post('/users', {
            email: 'x@example.com',
            name: 'X',
            role: Role.ADMIN,
          })
          .expect(403);
      },
    );

    it('answers 403 to an IES operator', async () => {
      const operator = await api.signInAs(Role.IES_OPERATOR, iesId);
      await operator.get('/users').expect(403);
      await operator
        .patch('/users/any', { name: 'X', reason: 'Because' })
        .expect(403);
    });
  });

  describe('creation', () => {
    it('creates an operator that sets its password from the emailed link', async () => {
      const response = await createUser({
        email: 'New.Operator@Example.com',
        name: 'New Operator',
        role: Role.IES_OPERATOR,
        iesId,
      }).expect(201);
      expect(response.body).toMatchObject({
        email: 'new.operator@example.com',
        role: Role.IES_OPERATOR,
        status: 'ACTIVE',
        iesId,
      });
      expect(JSON.stringify(response.body)).not.toMatch(/password|token/i);

      const token = sentLinks[0]?.split('/reset-password/')[1]?.split('?')[0];
      expect(token).toBeTruthy();
      await api
        .request()
        .post('/auth/reset-password')
        .send({ token, newPassword: 'FirstPassword#2027' })
        .expect(200);
      const session = await api.signIn(
        'new.operator@example.com',
        'FirstPassword#2027',
      );
      await session.get('/users').expect(403);
    });

    it('rejects a repeated email with 409 and bad data with 400', async () => {
      const body = {
        email: 'dup@example.com',
        name: 'Dup',
        role: Role.SUPERVISOR,
      };
      await createUser(body).expect(201);
      await createUser({ ...body, email: 'DUP@example.com' }).expect(409);
      await createUser({
        ...body,
        email: 'a@example.com',
        role: Role.STUDENT,
      }).expect(400);
      await createUser({
        ...body,
        email: 'b@example.com',
        status: 'ACTIVE',
      }).expect(400);
      await createUser({ ...body, email: 'c@example.com', iesId }).expect(400);
      await createUser({
        email: 'd@example.com',
        name: 'D',
        role: Role.IES_OPERATOR,
        iesId: 'unknown-ies',
      }).expect(400);
      await createUser({
        email: 'e@example.com',
        name: 'E',
        role: Role.IES_OPERATOR,
      }).expect(400);
    });
  });

  describe('lifecycle', () => {
    it('updates, lists and filters users', async () => {
      const id = idOf(
        await createUser({
          email: 'life@example.com',
          name: 'Lifecycle Person',
          role: Role.SUPERVISOR,
        }).expect(201),
      );

      await admin.patch(`/users/${id}`, { name: 'Renamed' }).expect(400);
      const updated = await admin
        .patch(`/users/${id}`, {
          role: Role.ADMIN,
          reason: 'Needs full control',
        })
        .expect(200);
      expect(updated.body).toMatchObject({ role: Role.ADMIN, iesId: null });

      const found = await admin
        .get('/users?search=LIFECYCLE&role=ADMIN')
        .expect(200);
      expect(found.body).toMatchObject({ meta: { total: 1 } });
      const renamed = await admin
        .get('/users?search=lifecycle&role=ADMIN')
        .expect(200);
      expect(renamed.body).toMatchObject({ meta: { total: 1 } });
      await admin.get(`/users/${id}`).expect(200);
      await admin.get('/users/missing').expect(404);
    });

    it('blocks a deactivated user even with a valid token, until reactivated', async () => {
      const email = 'blocked@example.com';
      await api.createUser(email, Role.SUPERVISOR);
      const target = await api.signIn(email);
      await target.get('/users').expect(403); // authenticated, but not an administrator
      const id = await idByEmail(email);

      await admin
        .post(`/users/${id}/deactivate`, { reason: 'Left the program' })
        .expect(200);
      await target.get('/users').expect(401); // the same token stops working
      await (await api.signIn(email)).get('/users').expect(401); // and so does a new one
      await admin
        .post(`/users/${id}/deactivate`, { reason: 'Again please' })
        .expect(409);

      await admin
        .post(`/users/${id}/activate`, { reason: 'Came back' })
        .expect(200);
      await (await api.signIn(email)).get('/users').expect(403);
    });

    it('does not let an administrator change or deactivate their own account', async () => {
      const email = 'self.admin@example.com';
      await api.createUser(email, Role.ADMIN);
      const self = await api.signIn(email);
      const id = await idByEmail(email);

      await self
        .post(`/users/${id}/deactivate`, { reason: 'Testing myself' })
        .expect(409);
      await self
        .patch(`/users/${id}`, {
          role: Role.SUPERVISOR,
          reason: 'Testing myself',
        })
        .expect(409);
      await self
        .patch(`/users/${id}`, { name: 'New Name', reason: 'Testing myself' })
        .expect(200);
    });
  });
});
