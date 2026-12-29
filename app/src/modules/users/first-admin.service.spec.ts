import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeTransactionRunner,
  RecordingAuditLogger,
} from '../../../test/fakes/recording-ports.js';
import { Role, UserStatus } from '../../common/enums/index.js';
import { InMemoryUsersDao } from '../../../test/fakes/in-memory-users.js';
import { FirstAdminService } from './first-admin.service.js';

const FIRST = { email: 'first@example.com', name: 'First Admin' };

describe('FirstAdminService', () => {
  const invitation = { send: vi.fn() };
  let users: InMemoryUsersDao;
  let audit: RecordingAuditLogger;
  let service: FirstAdminService;

  const account = (email: string, role: Role, status = UserStatus.ACTIVE) =>
    users.create({
      email,
      name: 'Other',
      role,
      status,
      iesId: null,
      studentId: null,
    });

  beforeEach(() => {
    invitation.send.mockReset().mockResolvedValue(true);
    users = new InMemoryUsersDao();
    audit = new RecordingAuditLogger();
    service = new FirstAdminService(
      users,
      invitation,
      new FakeTransactionRunner(),
      audit,
    );
  });

  it('creates an active administrator, audits it and sends the link', async () => {
    await expect(service.create(FIRST)).resolves.toEqual({
      created: true,
      invited: true,
    });

    const admin = await users.findByEmail(FIRST.email);
    expect(admin).toMatchObject({
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      iesId: null,
    });
    expect(invitation.send).toHaveBeenCalledWith(admin);
    expect(audit.entries).toMatchObject([
      { userId: null, action: 'CREATE', entity: 'User', entityId: admin?.id },
    ]);
    // The audit log keeps no personal data.
    expect(JSON.stringify(audit.entries)).not.toContain(FIRST.email);
  });

  it('sends the link again, without another account, when it is repeated', async () => {
    invitation.send.mockResolvedValueOnce(false);
    await expect(service.create(FIRST)).resolves.toEqual({
      created: true,
      invited: false,
    });

    await expect(service.create(FIRST)).resolves.toEqual({
      created: false,
      invited: true,
    });
    await expect(users.countActiveAdmins('')).resolves.toBe(1);
    expect(audit.entries).toHaveLength(1);
  });

  it('refuses when another administrator is active', async () => {
    await account('boss@example.com', Role.ADMIN);

    await expect(service.create(FIRST)).rejects.toThrow(ConflictException);
    await expect(users.findByEmail(FIRST.email)).resolves.toBeNull();
    expect(invitation.send).not.toHaveBeenCalled();
  });

  it.each([
    ['a supervisor', Role.SUPERVISOR, UserStatus.ACTIVE],
    ['an inactive administrator', Role.ADMIN, UserStatus.INACTIVE],
  ])('never promotes the account of %s', async (_case, role, status) => {
    await account(FIRST.email, role, status);

    await expect(service.create(FIRST)).rejects.toThrow(ConflictException);
    expect(invitation.send).not.toHaveBeenCalled();
  });
});
