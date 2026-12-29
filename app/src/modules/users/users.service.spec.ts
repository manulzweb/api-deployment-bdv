import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecordingAuditLogger } from '../../../test/fakes/recording-ports.js';
import { adminUser, operatorOf } from '../../../test/helpers/users.js';
import type { AuthUser } from '../../common/decorators/index.js';
import { IesStatus, Role, UserStatus } from '../../common/enums/index.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import { IesService } from '../ies/ies.service.js';
import { AccountInvitation } from './account-invitation.js';
import { InMemoryUsersDao } from '../../../test/fakes/in-memory-users.js';
import { UsersDao } from './dao/users.dao.js';
import { UsersService } from './users.service.js';
import type { User } from './users.types.js';

describe('UsersService', () => {
  const ies = { findOne: vi.fn() };
  const invitation = { send: vi.fn() };
  let dao: InMemoryUsersDao;
  let service: UsersService;
  let audit: RecordingAuditLogger;

  const createOperator = (email = 'op@example.com') =>
    service.create(
      { email, name: 'Operator', role: Role.IES_OPERATOR, iesId: 'ies-1' },
      adminUser,
    );
  const by = (actor: AuthUser) => ({ actor, sourceIp: '10.0.0.1' });
  const setStatus = (id: string, status: UserStatus, actor = adminUser) =>
    service.changeStatus(id, { status, reason: 'Review' }, by(actor));
  const createAdmin = (email: string) =>
    service.create({ email, name: 'Admin', role: Role.ADMIN }, adminUser);

  beforeEach(async () => {
    ies.findOne
      .mockReset()
      .mockResolvedValue({ id: 'ies-1', status: IesStatus.ACTIVE });
    invitation.send.mockReset().mockResolvedValue(undefined);
    dao = new InMemoryUsersDao();
    audit = new RecordingAuditLogger();

    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: UsersDao, useValue: dao },
        { provide: IesService, useValue: ies },
        { provide: AccountInvitation, useValue: invitation },
        { provide: AuditLogger, useValue: audit },
      ],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  describe('create', () => {
    it('creates an active account and sends the password link', async () => {
      const user = await createOperator();

      expect(user).toMatchObject({
        status: UserStatus.ACTIVE,
        role: Role.IES_OPERATOR,
        iesId: 'ies-1',
        studentId: null,
      });
      expect(invitation.send).toHaveBeenCalledWith(user);
    });

    it('requires an IES for an operator and forbids one for the Secretariat', async () => {
      await expect(
        service.create(
          { email: 'a@example.com', name: 'A', role: Role.IES_OPERATOR },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.create(
          {
            email: 'b@example.com',
            name: 'B',
            role: Role.SUPERVISOR,
            iesId: 'ies-1',
          },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
      expect(invitation.send).not.toHaveBeenCalled();
    });

    it('rejects an unknown or inactive IES with 400', async () => {
      ies.findOne.mockRejectedValueOnce(new NotFoundException());
      await expect(createOperator()).rejects.toThrow(BadRequestException);

      ies.findOne.mockResolvedValueOnce({
        id: 'ies-1',
        status: IesStatus.INACTIVE,
      });
      await expect(createOperator()).rejects.toThrow(BadRequestException);
    });

    it('rejects a repeated email, ignoring case', async () => {
      await createOperator('Op@Example.com');
      await expect(createOperator('op@example.com')).rejects.toMatchObject({
        status: 409,
      });
    });

    it('answers 409 when the email is taken between the check and the insert', async () => {
      await createOperator();
      vi.spyOn(dao, 'findByEmail').mockResolvedValueOnce(null);
      vi.spyOn(dao, 'create').mockRejectedValueOnce(new Error('unique'));

      await expect(createOperator()).rejects.toMatchObject({ status: 409 });
    });

    it('does not hide other insert errors', async () => {
      vi.spyOn(dao, 'create').mockRejectedValueOnce(new Error('database down'));

      await expect(createOperator()).rejects.toThrow('database down');
    });
  });

  describe('update', () => {
    it('changes the role and drops the IES of a former operator', async () => {
      const operator = await createOperator();
      const updated = await service.update(
        operator.id,
        { role: Role.SUPERVISOR, reason: 'Promoted to supervisor' },
        by(adminUser),
      );
      expect(updated).toMatchObject({ role: Role.SUPERVISOR, iesId: null });
    });

    it('does not write the role back when only the name changes', async () => {
      const operator = await createOperator();
      const update = vi.spyOn(dao, 'update');

      await service.update(
        operator.id,
        { name: 'Renamed', reason: 'Typo' },
        by(adminUser),
      );

      expect(update.mock.calls[0]?.[1].role).toBeUndefined();
    });

    it('moves an operator to another IES', async () => {
      const operator = await createOperator();
      ies.findOne.mockResolvedValueOnce({
        id: 'ies-2',
        status: IesStatus.DRAFT,
      });
      const updated = await service.update(
        operator.id,
        { iesId: 'ies-2', reason: 'Reassigned' },
        by(adminUser),
      );
      expect(updated.iesId).toBe('ies-2');
    });

    it('does not let an administrator change their own role', async () => {
      const self = await createAdmin('self@example.com');
      await createAdmin('other@example.com');
      await expect(
        service.update(
          self.id,
          { role: Role.SUPERVISOR, reason: 'Stepping down' },
          by({ ...adminUser, id: self.id }),
        ),
      ).rejects.toMatchObject({ status: 409 });
    });

    it('does not remove the role of the last active administrator', async () => {
      const last = await createAdmin('last@example.com');
      await expect(
        service.update(
          last.id,
          { role: Role.SUPERVISOR, reason: 'Demotion' },
          by(adminUser),
        ),
      ).rejects.toMatchObject({ status: 409 });
    });

    it('refuses to edit a student account', async () => {
      const student = await dao.create({
        email: 's@example.com',
        name: 'S',
        role: Role.STUDENT,
        status: UserStatus.ACTIVE,
        iesId: 'ies-1',
        studentId: 'student-1',
      });
      await expect(
        service.update(
          student.id,
          { name: 'X', reason: 'Rename' },
          by(adminUser),
        ),
      ).rejects.toMatchObject({ status: 409 });
    });

    it('answers 404 for an unknown user', async () => {
      await expect(
        service.update(
          'missing',
          { name: 'X', reason: 'Rename' },
          by(adminUser),
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('deactivate and activate', () => {
    it('deactivates an account and closes its sessions', async () => {
      const operator = await createOperator();
      const updated = await setStatus(
        operator.id,
        UserStatus.INACTIVE,
        adminUser,
      );

      expect(updated.status).toBe(UserStatus.INACTIVE);
      expect(dao.revokedSessionsOf).toEqual([operator.id]);
      await expect(
        setStatus(operator.id, UserStatus.INACTIVE, adminUser),
      ).rejects.toMatchObject({ status: 409 });
    });

    it('does not let an administrator deactivate themselves', async () => {
      const self = await createAdmin('self@example.com');
      await createAdmin('other@example.com');
      await expect(
        setStatus(self.id, UserStatus.INACTIVE, { ...adminUser, id: self.id }),
      ).rejects.toMatchObject({ status: 409 });
    });

    it('keeps at least one active administrator', async () => {
      const last = await createAdmin('last@example.com');
      await expect(
        setStatus(last.id, UserStatus.INACTIVE, operatorOf('ies-1')),
      ).rejects.toMatchObject({ status: 409 });

      await createAdmin('second@example.com');
      await expect(
        setStatus(last.id, UserStatus.INACTIVE, adminUser),
      ).resolves.toMatchObject({ status: UserStatus.INACTIVE });
    });

    it('lets only one of two concurrent changes take an administrator away', async () => {
      const first = await createAdmin('first@example.com');
      const second = await createAdmin('second@example.com');

      const results = await Promise.allSettled([
        setStatus(first.id, UserStatus.INACTIVE, {
          ...adminUser,
          id: second.id,
        }),
        service.update(
          second.id,
          { role: Role.SUPERVISOR, reason: 'Demotion' },
          by({ ...adminUser, id: first.id }),
        ),
      ]);

      expect(results.map(({ status }) => status).sort()).toEqual([
        'fulfilled',
        'rejected',
      ]);
      expect(results.find(({ status }) => status === 'rejected')).toMatchObject(
        { reason: { status: 409 } },
      );
      await expect(dao.countActiveAdmins('nobody')).resolves.toBe(1);
    });

    it('reactivates an inactive account and rejects an active one', async () => {
      const operator: User = await createOperator();
      await expect(
        setStatus(operator.id, UserStatus.ACTIVE),
      ).rejects.toMatchObject({ status: 409 });
      await setStatus(operator.id, UserStatus.INACTIVE, adminUser);
      await expect(
        setStatus(operator.id, UserStatus.ACTIVE),
      ).resolves.toMatchObject({ status: UserStatus.ACTIVE });
    });

    it('changes the status in both directions through changeStatus', async () => {
      const operator = await createOperator();

      await expect(
        setStatus(operator.id, UserStatus.INACTIVE),
      ).resolves.toMatchObject({ status: UserStatus.INACTIVE });
      await expect(
        setStatus(operator.id, UserStatus.ACTIVE),
      ).resolves.toMatchObject({ status: UserStatus.ACTIVE });
    });

    it('does not reactivate an operator of an inactive IES', async () => {
      const operator = await createOperator();
      await setStatus(operator.id, UserStatus.INACTIVE, adminUser);
      ies.findOne.mockResolvedValueOnce({
        id: 'ies-1',
        status: IesStatus.INACTIVE,
      });

      await expect(setStatus(operator.id, UserStatus.ACTIVE)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  it('audits who changed what, why and from where', async () => {
    const operator = await createOperator();
    await service.update(
      operator.id,
      { role: Role.SUPERVISOR, reason: 'Promoted' },
      by(adminUser),
    );
    await setStatus(operator.id, UserStatus.INACTIVE);
    // A refused change leaves no trace.
    await setStatus(operator.id, UserStatus.INACTIVE).catch(() => undefined);

    const common = {
      userId: adminUser.id,
      entity: 'User',
      entityId: operator.id,
      sourceIp: '10.0.0.1',
    };
    expect(audit.entries).toMatchObject([
      {
        ...common,
        action: 'UPDATE',
        reason: 'Promoted',
        oldValue: { role: Role.IES_OPERATOR, iesId: 'ies-1' },
        newValue: {
          body: { role: Role.SUPERVISOR },
          result: { role: Role.SUPERVISOR, iesId: null },
        },
      },
      {
        ...common,
        action: 'STATUS_CHANGE',
        oldValue: { status: UserStatus.ACTIVE },
        newValue: { result: { status: UserStatus.INACTIVE } },
      },
    ]);
  });

  it('lists users by page with filters', async () => {
    await createOperator('a@example.com');
    await createAdmin('b@example.com');

    const page = await service.findAll({
      page: 1,
      limit: 10,
      role: Role.ADMIN,
    });
    expect(page.meta.total).toBe(1);
    expect(page.data[0]?.email).toBe('b@example.com');
  });
});
