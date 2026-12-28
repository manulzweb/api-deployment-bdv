import { ConfigModule } from '@nestjs/config';
import { Global, Module } from '@nestjs/common';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { Role } from '../../../src/common/enums/index.js';
import { AuditService } from '../../../src/modules/audit/audit.service.js';
import { IesModule } from '../../../src/modules/ies/ies.module.js';
import { MailService } from '../../../src/modules/mail/mail.service.js';
import { PasswordRecoveryModule } from '../../../src/modules/password-recovery/password-recovery.module.js';
import { UsersModule } from '../../../src/modules/users/users.module.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

const sentLinks: string[] = [];
const mailbox = { failing: false };
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

@Global()
@Module({
  providers: [
    {
      provide: MailService,
      useValue: {
        sendPasswordRecoveryEmail: (_e: string, _n: string, url: string) =>
          Promise.resolve(void sentLinks.push(url)),
        sendAccountInvitationEmail: (_e: string, _n: string, url: string) =>
          mailbox.failing
            ? Promise.reject(new Error('SMTP down'))
            : Promise.resolve(void sentLinks.push(url)),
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
    mailbox.failing = false;
  });

  afterAll(() => api?.close());

  describe('access by role (RBAC)', () => {
    it('excludes student accounts before counting staff pages', async () => {
      await api.signInAs(Role.STUDENT, undefined, 'student-directory');
      const students = await admin.get('/users?role=STUDENT').expect(200);
      expect(students.body.meta.total).toBeGreaterThan(0);
      const filtered = await admin
        .get('/users?staffOnly=true&role=STUDENT')
        .expect(200);
      expect(filtered.body).toMatchObject({ data: [], meta: { total: 0 } });
      const staff = await admin
        .get('/users?staffOnly=true&limit=1')
        .expect(200);
      expect(staff.body.data[0].role).not.toBe(Role.STUDENT);
    });

    it('answers 401 without a token', async () => {
      const failure = await api.anonymous().get('/users').expect(401);
      expect(failure.body).toMatchObject({
        statusCode: 401,
        message: expect.anything(),
      });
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

      const token = new URL(sentLinks[0]).searchParams.get('token');
      expect(token).toBeTruthy();
      await api
        .request()
        .post('/api/v1/auth/reset-password')
        .send({ token, newPassword: 'FirstPassword#2027' })
        .expect(200);
      const session = await api.signIn(
        'new.operator@example.com',
        'FirstPassword#2027',
      );
      await session.get('/users').expect(403);
    });

    it('keeps the invitation link valid for two days, unlike a recovery link', async () => {
      const invite = async (email: string): Promise<string> => {
        await createUser({ email, name: 'Late', role: Role.SUPERVISOR }).expect(
          201,
        );
        const link = sentLinks.pop() ?? '';
        return new URL(link).searchParams.get('token') ?? '';
      };
      const reset = (token: string) =>
        api
          .request()
          .post('/api/v1/auth/reset-password')
          .send({ token, newPassword: 'LatePassword#2027' });
      const onTime = await invite('on.time@example.com');
      const late = await invite('too.late@example.com');
      await api
        .request()
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'too.late@example.com' })
        .expect(200);
      await vi.waitFor(() => expect(sentLinks).toHaveLength(1));
      const recovery =
        sentLinks.pop()?.split('/reset-password/')[1]?.split('?')[0] ?? '';

      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 16 * MINUTE_MS });
      try {
        await reset(recovery).expect(400);
        vi.setSystemTime(Date.now() + 47 * HOUR_MS);
        await reset(onTime).expect(200);
        vi.setSystemTime(Date.now() + 2 * HOUR_MS);
        await reset(late).expect(400);
      } finally {
        vi.useRealTimers();
      }
    });

    it('creates the account even when the invitation email fails', async () => {
      mailbox.failing = true;
      const response = await createUser({
        email: 'no.mail@example.com',
        name: 'No Mail',
        role: Role.SUPERVISOR,
      }).expect(201);

      expect(sentLinks).toEqual([]);
      await admin.get(`/users/${idOf(response)}`).expect(200);
    });

    it('rejects a repeated email with 409 and bad data with 400', async () => {
      const body = {
        email: 'dup@example.com',
        name: 'Dup',
        role: Role.SUPERVISOR,
      };
      await createUser(body).expect(201);
      const failure = await createUser({
        ...body,
        email: 'DUP@example.com',
      }).expect(409);
      expect(failure.body).toMatchObject({
        statusCode: 409,
        message: expect.anything(),
      });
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
      const cookie = (await api.logIn(email).expect(200)).headers['set-cookie'];
      await target.get('/users').expect(403); // authenticated, but not an administrator
      const id = await idByEmail(email);

      await admin
        .patch(`/users/${id}/status`, {
          status: 'INACTIVE',
          reason: 'Left the program',
        })
        .expect(200);
      await target.get('/users').expect(401); // the same token stops working
      // The better-auth session is gone too: no session, no new JWT.
      const session = await api
        .request()
        .get('/api/auth/get-session')
        .set('Cookie', cookie)
        .expect(200);
      expect(session.body).toBeNull();
      await api
        .request()
        .get('/api/auth/token')
        .set('Cookie', cookie)
        .expect(401);
      await api
        .request()
        .post('/api/v1/auth/refresh')
        .set('Cookie', cookie)
        .expect(401);
      // And no new session can be opened, through either login route.
      const login = await api.logIn(email).expect(401);
      expect(login.body).toMatchObject({ code: 'ACCOUNT_INACTIVE' });
      await api
        .request()
        .post('/api/auth/sign-in/email')
        .set('Origin', 'http://localhost:3000')
        .send({ email, password: 'ClaveSegura123' }) // gitleaks:allow -- Test login fixture.
        .expect(401);
      await admin
        .patch(`/users/${id}/status`, {
          status: 'INACTIVE',
          reason: 'Again please',
        })
        .expect(409);

      await admin
        .patch(`/users/${id}/status`, { status: 'ACTIVE', reason: 'Came back' })
        .expect(200);
      await (await api.signIn(email)).get('/users').expect(403);
    });

    it('does not let an administrator change or deactivate their own account', async () => {
      const email = 'self.admin@example.com';
      await api.createUser(email, Role.ADMIN);
      const self = await api.signIn(email);
      const id = await idByEmail(email);

      await self
        .patch(`/users/${id}/status`, {
          status: 'INACTIVE',
          reason: 'Testing myself',
        })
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
