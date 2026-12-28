import { Global, Module } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Role } from '../../../src/common/enums/index.js';
import { AuditLogWriter } from '../../../src/common/ports/audit-log-writer.js';
import { SessionsModule } from '../../../src/modules/sessions/sessions.module.js';
import type { SessionPageResponse } from '../../../src/modules/sessions/dto/session-response.dto.js';
import { TestApi, type ApiSession } from '../../helpers/test-api.js';

const audited: { newValue: { event: string } }[] = [];
let auditFails = false;

@Global()
@Module({
  providers: [
    {
      provide: AuditLogWriter,
      useValue: {
        record: (entry: { newValue: { event: string } }) => {
          if (auditFails) return Promise.reject(new Error('audit is down'));
          audited.push(entry);
          return Promise.resolve();
        },
      },
    },
  ],
  exports: [AuditLogWriter],
})
class FakeAuditModule {}

describe('Own sessions (e2e)', () => {
  let api: TestApi;
  let email: string;
  let laptop: ApiSession;
  let phone: ApiSession;
  let userNumber = 0;

  const list = async (session: ApiSession): Promise<SessionPageResponse> =>
    (await session.get('/auth/sessions').expect(200))
      .body as SessionPageResponse;
  const currentId = async (session: ApiSession): Promise<string> => {
    const { data } = await list(session);
    return data.find(({ current }) => current)?.id ?? '';
  };

  beforeAll(async () => {
    api = await TestApi.start([FakeAuditModule, SessionsModule]);
  });

  beforeEach(async () => {
    audited.length = 0;
    auditFails = false;
    email = `sessions.${(userNumber += 1)}@example.com`;
    await api.createUser(email, Role.SUPERVISOR);
    laptop = await api.signIn(email);
    phone = await api.signIn(email);
  });

  afterAll(() => api?.close());

  it('lists the sessions, marks the current one and hides the tokens', async () => {
    const page = await list(phone);
    expect(page.meta.total).toBe(2);
    expect(page.data.filter(({ current }) => current)).toHaveLength(1);
    expect(Object.keys(page.data[0]).sort()).toEqual([
      'createdAt',
      'current',
      'expiresAt',
      'id',
      'ipAddress',
      'userAgent',
    ]);
    expect(await currentId(phone)).not.toBe(await currentId(laptop));
  });

  it('closes one session and its access token stops working', async () => {
    const id = await currentId(laptop);
    await phone.post(`/auth/sessions/${id}/revoke`).expect(204);
    await laptop.get('/auth/me').expect(401);
    await phone.get('/auth/me').expect(200);
    await phone.post(`/auth/sessions/${id}/revoke`).expect(404);
    expect(audited).toHaveLength(1);
    expect(audited[0].newValue.event).toBe('session_revoked');
  });

  it('answers 404 for the session of another user and keeps it open', async () => {
    const stranger = await api.signInAs(Role.ADMIN);
    const id = await currentId(stranger);
    await phone.post(`/auth/sessions/${id}/revoke`).expect(404);
    await stranger.get('/auth/me').expect(200);
    expect(audited).toHaveLength(0);
  });

  it('closes every other session of the user, and only theirs', async () => {
    const stranger = await api.signInAs(Role.ADMIN);
    const first = await phone.post('/auth/logout-others').expect(200);
    expect(first.body).toEqual({ closedCount: 1 });
    await laptop.get('/auth/me').expect(401);
    await phone.get('/auth/me').expect(200);
    await stranger.get('/auth/me').expect(200);

    const second = await phone.post('/auth/logout-others').expect(200);
    expect(second.body).toEqual({ closedCount: 0 });
    expect(audited).toHaveLength(1);
  });

  it('closes the session even if the audit log fails', async () => {
    auditFails = true;
    const id = await currentId(laptop);
    await phone.post(`/auth/sessions/${id}/revoke`).expect(204);
    await laptop.get('/auth/me').expect(401);
  });

  it('needs a signed-in user', async () => {
    await api.anonymous().get('/auth/sessions').expect(401);
    await api.anonymous().post('/auth/logout-others').expect(401);
  });
});
