import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { AuthorizationModule } from '@nestjs/authorization';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BeneficiaryStatus,
  BeneficiaryStatusCause,
  Role,
} from '../../common/enums/index.js';
import { AccessPolicy } from '../../common/guards/access.policy.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import { EventPublisher } from '../../common/ports/event-publisher.js';
import { TenantTransactionRunner } from '../../common/ports/tenant-transaction-runner.js';
import { IesSchemaNotFoundError } from '../../database/tenant-prisma.service.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
  RecordingEventPublisher,
} from '../../../test/support/recording-ports.js';
import {
  adminUser,
  operatorOf,
  supervisorUser,
} from '../../../test/support/users.js';
import {
  FakeIesDirectory,
  FakeProgramDirectory,
  InMemoryBeneficiaryDao,
  reference,
} from '../../../test/support/beneficiary-fakes.js';
import {
  buildBeneficiary,
  buildCreateBeneficiaryDto,
} from '../../../test/fixtures/beneficiaries.js';
import { ScopeService } from '../auth/index.js';
import type { AuthUser } from '../../common/decorators/index.js';
import {
  BENEFICIARY_REGISTERED_EVENT,
  BENEFICIARY_STATUS_CHANGED_EVENT,
  type Beneficiary,
} from './beneficiaries.types.js';
import {
  beneficiaryOperationsOf,
  type BeneficiaryOperations,
} from '../../../test/support/beneficiary-operations.js';
import { BENEFICIARY_SERVICES } from './beneficiary-services.js';
import {
  BeneficiaryDao,
  DuplicateDocumentNumberError,
} from './dao/beneficiary.dao.js';
import { IesDirectory } from './ies-directory.js';
import { ProgramDirectory } from './program-directory.js';
import { AccountInvitation } from '../users/account-invitation.js';
import {
  StudentAccountDao,
  StudentEmailUniqueViolationError,
  type StudentAccount,
} from './dao/student-account.dao.js';
import { InMemoryStudentAccountDao } from '../../../test/support/student-account-fakes.js';

const pagination = { page: 1, limit: 20 };

describe('Beneficiary services', () => {
  let dao: InMemoryBeneficiaryDao;
  let transactions: FakeTenantTransactionRunner;
  let audit: RecordingAuditLogger;
  let events: RecordingEventPublisher;
  let service: BeneficiaryOperations;
  let studentAccounts: InMemoryStudentAccountDao;
  const invitation = {
    send: vi.fn(async (_account: StudentAccount) => undefined),
  };

  const store = (overrides: Partial<Beneficiary> = {}) => {
    const beneficiary = buildBeneficiary(overrides);
    dao.rows.set(beneficiary.id, beneficiary);
    return beneficiary;
  };

  const build = async (overrides: {
    dao?: BeneficiaryDao;
    programs?: ProgramDirectory;
  }) => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthorizationModule.forRoot()],
      providers: [
        ...BENEFICIARY_SERVICES,
        AccessPolicy,
        ScopeService,
        { provide: BeneficiaryDao, useValue: overrides.dao ?? dao },
        { provide: TenantTransactionRunner, useValue: transactions },
        { provide: AuditLogger, useValue: audit },
        { provide: EventPublisher, useValue: events },
        { provide: IesDirectory, useValue: new FakeIesDirectory() },
        {
          provide: ProgramDirectory,
          useValue: overrides.programs ?? new FakeProgramDirectory(),
        },
        { provide: StudentAccountDao, useValue: studentAccounts },
        { provide: AccountInvitation, useValue: invitation },
      ],
    }).compile();
    return beneficiaryOperationsOf(moduleRef);
  };

  beforeEach(async () => {
    dao = new InMemoryBeneficiaryDao();
    transactions = new FakeTenantTransactionRunner();
    audit = new RecordingAuditLogger();
    events = new RecordingEventPublisher();
    studentAccounts = new InMemoryStudentAccountDao();
    invitation.send.mockClear();
    service = await build({});
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('registers an ACTIVE beneficiary and audits it in the same transaction', async () => {
      const created = await service.create(
        buildCreateBeneficiaryDto(),
        adminUser,
      );

      expect(created).toMatchObject({
        status: BeneficiaryStatus.ACTIVE,
        iesId: 'ies-a',
        documentNumber: '1000000001',
      });
      expect(audit.entries).toMatchObject([
        {
          action: 'CREATE',
          entity: 'beneficiary',
          entityId: created.id,
          iesId: 'ies-a',
          userId: adminUser.id,
        },
      ]);
      expect(audit.transactions).toEqual([transactions.tx]);
      expect(studentAccounts.rows.get(created.id)).toMatchObject({
        email: created.email.toLowerCase(),
        name: created.fullName,
        iesId: created.iesId,
      });
      expect(invitation.send).toHaveBeenCalledWith(
        expect.objectContaining({ email: created.email.toLowerCase() }),
      );
      expect(dao.registrationHistory).toEqual([
        {
          beneficiaryId: created.id,
          newStatus: BeneficiaryStatus.ACTIVE,
          reason: 'Initial registration',
          effectiveDate: '2026-08-01',
          changedById: adminUser.id,
        },
      ]);
    });

    it('announces the registration after the commit, without personal data', async () => {
      const created = await service.create(
        buildCreateBeneficiaryDto(),
        adminUser,
      );

      expect(events.events).toEqual([
        {
          name: BENEFICIARY_REGISTERED_EVENT,
          payload: {
            beneficiaryId: created.id,
            iesId: created.iesId,
            programId: created.programId,
            cohortYear: created.cohortYear,
            userId: adminUser.id,
            occurredAt: expect.any(String),
          },
        },
      ]);
    });

    it('publishes nothing when the registration is rejected', async () => {
      await service.create(buildCreateBeneficiaryDto(), adminUser);
      events.events.length = 0;

      await expect(
        service.create(buildCreateBeneficiaryDto(), adminUser),
      ).rejects.toThrow();

      expect(events.events).toEqual([]);
    });

    it('still registers when a subscriber fails', async () => {
      vi.spyOn(events, 'publish').mockRejectedValueOnce(new Error('boom'));

      const created = await service.create(
        buildCreateBeneficiaryDto(),
        adminUser,
      );

      expect(dao.rows.has(created.id)).toBe(true);
    });

    it('rejects an email already used by another student', async () => {
      await service.create(buildCreateBeneficiaryDto(), adminUser);
      const second = buildCreateBeneficiaryDto({
        documentNumber: '1000000002',
      });
      await expect(service.create(second, adminUser)).rejects.toThrow(
        'already registered',
      );
      expect(dao.rows.size).toBe(1);
      expect(studentAccounts.rows.size).toBe(1);
      expect(invitation.send).toHaveBeenCalledTimes(1);
    });

    it('keeps personal data out of the registration audit entry', async () => {
      const created = await service.create(
        buildCreateBeneficiaryDto(),
        adminUser,
      );

      expect(audit.entries[0]?.newValue).toEqual({
        id: created.id,
        iesId: 'ies-a',
        programId: 'program-a',
        currentSemester: 1,
        admissionDate: '2026-08-01',
        cohortYear: 2026,
        status: BeneficiaryStatus.ACTIVE,
      });
    });

    it('lets an operator register in its own IES', async () => {
      await expect(
        service.create(buildCreateBeneficiaryDto(), operatorOf('ies-a')),
      ).resolves.toMatchObject({ iesId: 'ies-a' });
    });

    it('answers 404 when an operator registers in another IES', async () => {
      await expect(
        service.create(
          buildCreateBeneficiaryDto({ iesId: 'ies-b', programId: 'program-b' }),
          operatorOf('ies-a'),
        ),
      ).rejects.toThrow(NotFoundException);
      expect(dao.rows.size).toBe(0);
      expect(audit.entries).toEqual([]);
    });

    it('rejects an IES that does not exist', async () => {
      await expect(
        service.create(
          buildCreateBeneficiaryDto({ iesId: 'ies-missing' }),
          adminUser,
        ),
      ).rejects.toThrow('IES "ies-missing" does not exist.');
    });

    it.each([
      ['does not exist', 'program-missing'],
      ['belongs to another IES', 'program-b'],
    ])('rejects a program that %s', async (_case, programId) => {
      await expect(
        service.create(buildCreateBeneficiaryDto({ programId }), adminUser),
      ).rejects.toThrow(NotFoundException);
      expect(dao.rows.size).toBe(0);
    });

    it('rejects a document number registered in any IES', async () => {
      store({ iesId: 'ies-b', documentNumber: '1000000001' });

      await expect(
        service.create(buildCreateBeneficiaryDto(), adminUser),
      ).rejects.toThrow(ConflictException);
      expect(audit.entries).toEqual([]);
    });

    it('answers 409 when the unique index rejects a concurrent duplicate', async () => {
      dao.failNextCreateWith = new DuplicateDocumentNumberError();

      await expect(
        service.create(buildCreateBeneficiaryDto(), adminUser),
      ).rejects.toThrow(ConflictException);
    });

    it('does not turn other database errors into duplicates', async () => {
      dao.failNextCreateWith = new Error('connection lost');

      await expect(
        service.create(buildCreateBeneficiaryDto(), adminUser),
      ).rejects.toThrow('connection lost');
    });

    it('rejects an inactive program with 409', async () => {
      const programs = new FakeProgramDirectory();
      programs.programs.set(
        'program-a',
        reference('program-a', 'ies-a', { active: false }),
      );
      service = await build({ programs });

      await expect(
        service.create(buildCreateBeneficiaryDto(), adminUser),
      ).rejects.toThrow('Program "program-a" is inactive.');
      expect(dao.rows.size).toBe(0);
      expect(transactions.iesIds).toEqual([]);
    });

    it('checks the program again under its lock and stores nothing when it was deactivated meanwhile', async () => {
      const deactivated = new FakeProgramDirectory();
      deactivated.programs.set(
        'program-a',
        reference('program-a', 'ies-a', { active: false }),
      );
      // The service read the program active; the database has it inactive.
      dao = new InMemoryBeneficiaryDao(deactivated);
      service = await build({});

      await expect(
        service.create(buildCreateBeneficiaryDto(), adminUser),
      ).rejects.toThrow('Program "program-a" is inactive.');
      expect(dao.lockedPrograms).toEqual([transactions.tx]);
      expect(dao.rows.size).toBe(0);
      expect(studentAccounts.rows.size).toBe(0);
      expect(audit.entries).toEqual([]);
      expect(invitation.send).not.toHaveBeenCalled();
    });

    it('rejects a semester beyond the program duration with 400', async () => {
      const programs = new FakeProgramDirectory();
      programs.programs.set(
        'program-a',
        reference('program-a', 'ies-a', { durationSemesters: 4 }),
      );
      service = await build({ programs });

      await expect(
        service.create(
          buildCreateBeneficiaryDto({ currentSemester: 5 }),
          adminUser,
        ),
      ).rejects.toThrow(
        'Semester 5 exceeds the program duration of 4 semesters.',
      );
      expect(dao.rows.size).toBe(0);
    });

    it('answers 409 when the IES has no tenant schema yet', async () => {
      transactions.failWith = new IesSchemaNotFoundError(
        'ies-a',
        'has no schema yet',
      );

      await expect(
        service.create(buildCreateBeneficiaryDto(), adminUser),
      ).rejects.toThrow(
        'IES "ies-a" is not ready to register beneficiaries yet.',
      );
    });

    it('checks public data outside the tenant transaction', async () => {
      const ies = new FakeIesDirectory();
      const programs = new FakeProgramDirectory();
      const exists = vi.spyOn(ies, 'exists');
      const findById = vi.spyOn(programs, 'findById');
      const built = await Test.createTestingModule({
        imports: [AuthorizationModule.forRoot()],
        providers: [
          ...BENEFICIARY_SERVICES,
          AccessPolicy,
          ScopeService,
          { provide: BeneficiaryDao, useValue: dao },
          { provide: TenantTransactionRunner, useValue: transactions },
          { provide: AuditLogger, useValue: audit },
          { provide: IesDirectory, useValue: ies },
          { provide: ProgramDirectory, useValue: programs },
          { provide: StudentAccountDao, useValue: studentAccounts },
          { provide: AccountInvitation, useValue: invitation },
        ],
      }).compile();

      await beneficiaryOperationsOf(built).create(
        buildCreateBeneficiaryDto(),
        adminUser,
      );

      expect(exists).toHaveBeenCalledWith('ies-a');
      expect(findById).toHaveBeenCalledWith('program-a');
    });
  });

  describe('findAll', () => {
    beforeEach(() => {
      store({ id: 'b-1', iesId: 'ies-a' });
      store({ id: 'b-2', iesId: 'ies-b', documentNumber: '2' });
    });

    it('lists every IES for the administrator', async () => {
      const page = await service.findAll(pagination, adminUser);

      expect(page.data.map(({ id }) => id)).toEqual(['b-1', 'b-2']);
      expect(page.meta).toMatchObject({ total: 2, totalPages: 1 });
    });

    it('restricts an operator to its IES whatever the filters say', async () => {
      const page = await service.findAll(pagination, operatorOf('ies-a'));

      expect(page.data.map(({ id }) => id)).toEqual(['b-1']);
      expect(dao.filters).toEqual([{ iesId: 'ies-a' }]);
    });

    it('returns an empty page when an operator asks for another IES', async () => {
      const page = await service.findAll(
        { ...pagination, iesId: 'ies-b' },
        operatorOf('ies-a'),
      );

      expect(page).toMatchObject({ data: [], meta: { total: 0 } });
      expect(dao.filters).toEqual([]);
    });

    it('keeps the client filters inside the scope', async () => {
      await service.findAll(
        {
          ...pagination,
          status: BeneficiaryStatus.ACTIVE,
          cohortYear: 2026,
          search: 'Test',
        },
        operatorOf('ies-a'),
      );

      expect(dao.filters).toEqual([
        {
          iesId: 'ies-a',
          status: BeneficiaryStatus.ACTIVE,
          cohortYear: 2026,
          search: 'Test',
        },
      ]);
    });

    it('returns an empty page for a student scope', async () => {
      const student: AuthUser = {
        ...adminUser,
        scope: { type: 'STUDENT', studentId: 'b-1', iesId: 'ies-a' },
      };

      await expect(service.findAll(pagination, student)).resolves.toMatchObject(
        { data: [], meta: { total: 0 } },
      );
      expect(dao.filters).toEqual([]);
    });

    it('computes the pages from the total', async () => {
      const page = await service.findAll({ page: 2, limit: 1 }, adminUser);

      expect(page.data.map(({ id }) => id)).toEqual(['b-2']);
      expect(page.meta).toMatchObject({ page: 2, total: 2, totalPages: 2 });
    });
  });

  describe('findOne', () => {
    it('returns a beneficiary of the operator IES', async () => {
      const stored = store({ iesId: 'ies-a' });

      await expect(
        service.findOne(stored.id, operatorOf('ies-a')),
      ).resolves.toEqual(stored);
    });

    it.each([
      ['does not exist', 'missing'],
      ['belongs to another IES', 'beneficiary-1'],
    ])('answers 404 when it %s', async (_case, id) => {
      store({ iesId: 'ies-b' });

      await expect(service.findOne(id, operatorOf('ies-a'))).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('update', () => {
    it('rejects a semester correction if the program changed during the write', async () => {
      const stored = store();
      vi.spyOn(dao, 'update').mockResolvedValueOnce({
        ...stored,
        currentSemester: 2,
        programId: 'another-program',
      });
      await expect(
        service.update(
          stored.id,
          { currentSemester: 2, reason: 'Correct registration' },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);
      expect(audit.entries).toHaveLength(0);
    });

    it('saves the changes and audits only the changed fields', async () => {
      const stored = store();

      const updated = await service.update(
        stored.id,
        { phone: '3007654321' },
        adminUser,
      );

      expect(updated.phone).toBe('3007654321');
      expect(audit.entries).toEqual([
        expect.objectContaining({
          action: 'UPDATE',
          entityId: stored.id,
          iesId: 'ies-a',
          oldValue: { phone: '3001234567' },
          newValue: { phone: '3007654321' },
        }),
      ]);
      expect(audit.transactions).toEqual([transactions.tx]);
    });

    it('answers 404 for a beneficiary of another IES and changes nothing', async () => {
      const stored = store({ iesId: 'ies-b' });

      await expect(
        service.update(stored.id, { phone: '3007654321' }, operatorOf('ies-a')),
      ).rejects.toThrow(NotFoundException);
      expect(dao.rows.get(stored.id)?.phone).toBe('3001234567');
      expect(audit.entries).toEqual([]);
    });

    it('locks the row inside the transaction before reading the old values', async () => {
      const stored = store();

      await service.update(stored.id, { phone: '3007654321' }, adminUser);

      expect(dao.lockedReads).toEqual([transactions.tx]);
    });

    it('audits the values found under the lock, not the ones read before it', async () => {
      const stored = store();
      // Another edit commits between the scope check and the locked read.
      const findByIdForUpdate = dao.findByIdForUpdate.bind(dao);
      vi.spyOn(dao, 'findByIdForUpdate').mockImplementationOnce(
        async (id, tx) => {
          dao.rows.set(id, { ...stored, phone: '3110000000' });
          return findByIdForUpdate(id, tx);
        },
      );

      await service.update(stored.id, { phone: '3007654321' }, adminUser);

      expect(audit.entries[0]).toMatchObject({
        oldValue: { phone: '3110000000' },
        newValue: { phone: '3007654321' },
      });
    });

    it('updates the name and email of the student account in the same transaction', async () => {
      const stored = store();

      await service.update(
        stored.id,
        { fullName: 'New Name', email: 'new@example.com' },
        adminUser,
      );

      expect(studentAccounts.updates).toEqual([
        {
          data: {
            beneficiaryId: stored.id,
            email: 'new@example.com',
            name: 'New Name',
          },
          tx: transactions.tx,
        },
      ]);
    });

    it('revokes the old links and sessions and invites the new email after commit', async () => {
      const created = await service.create(
        buildCreateBeneficiaryDto(),
        adminUser,
      );
      invitation.send.mockClear();

      await service.update(
        created.id,
        { email: 'New.Address@Example.com' },
        adminUser,
      );

      const account = studentAccounts.rows.get(created.id);
      expect(studentAccounts.revoked).toEqual([
        { userId: account?.id, tx: transactions.tx },
      ]);
      expect(account).toMatchObject({
        email: 'new.address@example.com',
        emailVerified: false,
      });
      expect(invitation.send).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'new.address@example.com' }),
      );
    });

    it('drops an invitation whose address changed before it was sent', async () => {
      const lockedAccount = vi
        .spyOn(studentAccounts, 'withLockedAccount')
        .mockImplementationOnce((userId, work) =>
          work({
            id: userId,
            email: 'changed-meanwhile@example.com',
            name: 'Test Student',
            hasPassword: false,
          }),
        );

      await service.create(buildCreateBeneficiaryDto(), adminUser);

      await vi.waitFor(() => expect(lockedAccount).toHaveBeenCalled());
      expect(invitation.send).not.toHaveBeenCalled();
    });

    it('does not invite a student who already chose a password', async () => {
      const created = await service.create(
        buildCreateBeneficiaryDto(),
        adminUser,
      );
      const account = studentAccounts.rows.get(created.id);
      if (account) account.hasPassword = true;
      invitation.send.mockClear();

      await service.update(
        created.id,
        { email: 'other@example.com' },
        adminUser,
      );

      expect(studentAccounts.revoked).toHaveLength(1);
      expect(invitation.send).not.toHaveBeenCalled();
    });

    it.each([
      [
        'only the letter case of the email changes',
        { email: 'TEST@EXAMPLE.COM' },
      ],
      ['only the name changes', { fullName: 'Renamed Student' }],
    ])('keeps links and sessions when %s', async (_case, changes) => {
      const created = await service.create(
        buildCreateBeneficiaryDto({ email: 'test@example.com' }),
        adminUser,
      );
      invitation.send.mockClear();

      await service.update(created.id, changes, adminUser);

      expect(studentAccounts.revoked).toEqual([]);
      expect(invitation.send).not.toHaveBeenCalled();
    });

    it('does not invite when the edit fails after the account changed', async () => {
      const created = await service.create(
        buildCreateBeneficiaryDto(),
        adminUser,
      );
      invitation.send.mockClear();
      vi.spyOn(audit, 'record').mockRejectedValueOnce(
        new Error('audit table unavailable'),
      );

      await expect(
        service.update(created.id, { email: 'new@example.com' }, adminUser),
      ).rejects.toThrow('audit table unavailable');
      expect(invitation.send).not.toHaveBeenCalled();
    });

    it('answers 409 and audits nothing when the new email is taken meanwhile', async () => {
      const stored = store();
      studentAccounts.failNextUpdateWith =
        new StudentEmailUniqueViolationError();

      await expect(
        service.update(stored.id, { email: 'taken@example.com' }, adminUser),
      ).rejects.toThrow(ConflictException);
      expect(audit.entries).toEqual([]);
    });
  });

  describe('updateStatus', () => {
    const suspend = {
      status: BeneficiaryStatus.SUSPENDED,
      cause: BeneficiaryStatusCause.SUSPENSION,
      reason: 'Academic suspension',
      effectiveDate: '2026-12-11',
    };

    it('changes the status, keeps the history and audits the reason', async () => {
      const stored = store();

      const updated = await service.updateStatus(stored.id, suspend, adminUser);

      expect(updated).toMatchObject({
        status: BeneficiaryStatus.SUSPENDED,
        statusCause: BeneficiaryStatusCause.SUSPENSION,
      });
      expect(dao.history).toEqual([
        {
          previousStatus: BeneficiaryStatus.ACTIVE,
          previousCause: null,
          newStatus: BeneficiaryStatus.SUSPENDED,
          newCause: BeneficiaryStatusCause.SUSPENSION,
          reason: 'Academic suspension',
          effectiveDate: '2026-12-11',
          changedById: adminUser.id,
        },
      ]);
      expect(audit.entries).toEqual([
        expect.objectContaining({
          action: 'STATUS_CHANGE',
          entityId: stored.id,
          iesId: 'ies-a',
          oldValue: { status: BeneficiaryStatus.ACTIVE, cause: null },
          newValue: {
            status: BeneficiaryStatus.SUSPENDED,
            cause: BeneficiaryStatusCause.SUSPENSION,
            effectiveDate: '2026-12-11',
          },
          reason: 'Academic suspension',
        }),
      ]);
    });

    it('announces the change after the commit', async () => {
      const stored = store();

      await service.updateStatus(stored.id, suspend, adminUser);

      expect(events.events).toEqual([
        {
          name: BENEFICIARY_STATUS_CHANGED_EVENT,
          payload: {
            beneficiaryId: stored.id,
            iesId: 'ies-a',
            from: BeneficiaryStatus.ACTIVE,
            to: BeneficiaryStatus.SUSPENDED,
            effectiveDate: '2026-12-11',
            userId: adminUser.id,
            occurredAt: expect.any(String),
          },
        },
      ]);
    });

    it('publishes nothing when the transition is rejected', async () => {
      const stored = store({ status: BeneficiaryStatus.GRADUATED });

      await expect(
        service.updateStatus(stored.id, suspend, adminUser),
      ).rejects.toThrow(ConflictException);

      expect(events.events).toEqual([]);
    });

    it.each([
      [
        BeneficiaryStatus.WITHDRAWN,
        BeneficiaryStatusCause.WITHDRAWAL,
        BeneficiaryStatus.ACTIVE,
        undefined,
      ],
      [BeneficiaryStatus.ACTIVE, null, BeneficiaryStatus.ACTIVE, undefined],
      [
        BeneficiaryStatus.ACTIVE,
        null,
        BeneficiaryStatus.GRADUATED,
        BeneficiaryStatusCause.CONDONATION,
      ],
      [
        BeneficiaryStatus.ACTIVE,
        null,
        BeneficiaryStatus.WITHDRAWN,
        BeneficiaryStatusCause.BENEFIT_LOSS,
      ],
      [
        BeneficiaryStatus.WITHDRAWN,
        BeneficiaryStatusCause.WITHDRAWAL,
        BeneficiaryStatus.SUSPENDED,
        BeneficiaryStatusCause.SUSPENSION,
      ],
    ])(
      'answers 409 for %s (%s) → %s (%s) without writing',
      async (current, currentCause, requested, requestedCause) => {
        const stored = store({ status: current, statusCause: currentCause });

        await expect(
          service.updateStatus(
            stored.id,
            { ...suspend, status: requested, cause: requestedCause },
            adminUser,
          ),
        ).rejects.toThrow(ConflictException);
        expect(dao.history).toEqual([]);
        expect(audit.entries).toEqual([]);
      },
    );

    it('answers 409 when another request changed the status meanwhile', async () => {
      const stored = store();
      dao.beforeChangeStatus = () => {
        dao.rows.set(stored.id, {
          ...stored,
          status: BeneficiaryStatus.WITHDRAWN,
          statusCause: BeneficiaryStatusCause.WITHDRAWAL,
        });
      };

      await expect(
        service.updateStatus(stored.id, suspend, adminUser),
      ).rejects.toThrow('The beneficiary status changed meanwhile');
      expect(dao.history).toEqual([]);
      expect(audit.entries).toEqual([]);
    });

    it('answers 409 when only the cause changed meanwhile', async () => {
      const stored = store({
        status: BeneficiaryStatus.WITHDRAWN,
        statusCause: BeneficiaryStatusCause.BENEFIT_LOSS,
      });
      dao.beforeChangeStatus = () => {
        dao.rows.set(stored.id, {
          ...stored,
          statusCause: BeneficiaryStatusCause.WITHDRAWAL,
        });
      };

      await expect(
        service.updateStatus(stored.id, suspend, adminUser),
      ).rejects.toThrow('The beneficiary status changed meanwhile');
      expect(dao.history).toEqual([]);
    });

    it('answers 404 before checking the transition outside the scope', async () => {
      const stored = store({ iesId: 'ies-b' });

      await expect(
        service.updateStatus(stored.id, suspend, operatorOf('ies-a')),
      ).rejects.toThrow(NotFoundException);
      expect(dao.history).toEqual([]);
    });

    describe('roles', () => {
      const lossOf = () =>
        store({
          status: BeneficiaryStatus.WITHDRAWN,
          statusCause: BeneficiaryStatusCause.BENEFIT_LOSS,
        });
      const suspended = () =>
        store({
          status: BeneficiaryStatus.SUSPENDED,
          statusCause: BeneficiaryStatusCause.SUSPENSION,
        });

      it.each([
        ['an administrator', adminUser],
        ['a supervisor', supervisorUser],
      ])('lets %s reverse a benefit loss', async (_who, user) => {
        const stored = lossOf();

        await expect(
          service.updateStatus(stored.id, suspend, user),
        ).resolves.toMatchObject({
          status: BeneficiaryStatus.SUSPENDED,
          statusCause: BeneficiaryStatusCause.SUSPENSION,
        });
      });

      it('forbids an IES operator to reverse a benefit loss', async () => {
        const stored = lossOf();

        await expect(
          service.updateStatus(stored.id, suspend, operatorOf('ies-a')),
        ).rejects.toThrow(ForbiddenException);
        expect(dao.history).toEqual([]);
      });

      it('forbids a supervisor any change but the reversal', async () => {
        const stored = store();

        await expect(
          service.updateStatus(stored.id, suspend, supervisorUser),
        ).rejects.toThrow(ForbiddenException);
      });

      it.each([
        [
          'a benefit loss',
          suspended,
          BeneficiaryStatus.WITHDRAWN,
          BeneficiaryStatusCause.BENEFIT_LOSS,
        ],
        [
          'a graduation',
          () => store(),
          BeneficiaryStatus.GRADUATED,
          BeneficiaryStatusCause.GRADUATION,
        ],
      ])('forbids an IES operator %s', async (_what, stored, status, cause) => {
        const { id } = stored();

        await expect(
          service.updateStatus(
            id,
            { ...suspend, status, cause },
            operatorOf('ies-a'),
          ),
        ).rejects.toThrow(ForbiddenException);
        expect(dao.history).toEqual([]);
      });

      it.each([
        [
          'records a benefit loss',
          suspended,
          BeneficiaryStatus.WITHDRAWN,
          BeneficiaryStatusCause.BENEFIT_LOSS,
        ],
        [
          'graduates',
          () => store(),
          BeneficiaryStatus.GRADUATED,
          BeneficiaryStatusCause.GRADUATION,
        ],
      ])('an administrator %s', async (_what, stored, status, cause) => {
        const { id } = stored();

        await expect(
          service.updateStatus(id, { ...suspend, status, cause }, adminUser),
        ).resolves.toMatchObject({ status, statusCause: cause });
      });

      it.each([
        [BeneficiaryStatus.SUSPENDED, BeneficiaryStatusCause.DEFERRAL],
        [BeneficiaryStatus.WITHDRAWN, BeneficiaryStatusCause.WITHDRAWAL],
      ])(
        'lets an IES operator move an active student to %s (%s)',
        async (status, cause) => {
          const stored = store();

          await expect(
            service.updateStatus(
              stored.id,
              { ...suspend, status, cause },
              operatorOf('ies-a'),
            ),
          ).resolves.toMatchObject({ status, statusCause: cause });
        },
      );
    });
  });

  describe('graduateForPromotion', () => {
    const graduate = (role: Role) =>
      service.graduateForPromotion(
        {
          role,
          beneficiaryId: 'beneficiary-1',
          reason: 'Promotion (PROMOTED) for period 2026-2.',
          effectiveDate: '2026-12-11',
          userId: 'user-1',
        },
        transactions.tx,
      );

    it('lets the promotion of an IES operator graduate an active student', async () => {
      store();

      await expect(graduate(Role.IES_OPERATOR)).resolves.toMatchObject({
        status: BeneficiaryStatus.GRADUATED,
        statusCause: BeneficiaryStatusCause.GRADUATION,
      });
      expect(dao.history).toEqual([
        expect.objectContaining({
          previousStatus: BeneficiaryStatus.ACTIVE,
          newStatus: BeneficiaryStatus.GRADUATED,
          newCause: BeneficiaryStatusCause.GRADUATION,
        }),
      ]);
    });

    it('answers 409 for a student who is not active', async () => {
      store({
        status: BeneficiaryStatus.SUSPENDED,
        statusCause: BeneficiaryStatusCause.DEFERRAL,
      });

      await expect(graduate(Role.ADMIN)).rejects.toThrow(ConflictException);
      expect(dao.history).toEqual([]);
    });
  });

  it('keeps a registered beneficiary available to later reads', async () => {
    const created = await service.create(
      buildCreateBeneficiaryDto(),
      adminUser,
    );

    await expect(service.findOne(created.id, adminUser)).resolves.toEqual(
      created,
    );
    const page = await service.findAll(pagination, adminUser);
    expect(page.data.map(({ id }) => id)).toEqual([created.id]);
  });
});
