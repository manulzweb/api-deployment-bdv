import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeProgramBeneficiaryDao,
  InMemoryProgramDao,
} from '../../../test/support/in-memory-programs.js';
import {
  FakeTransactionRunner,
  RecordingAuditLogWriter,
} from '../../../test/support/recording-ports.js';
import {
  adminUser,
  operatorOf,
  studentOf,
} from '../../../test/support/users.js';
import { ProgramSchedule } from '../../common/enums/index.js';
import { AuditLogWriter } from '../../common/ports/audit-log-writer.js';
import { TransactionRunner } from '../../common/ports/transaction-runner.js';
import { ScopeService } from '../auth/index.js';
import { ProgramBeneficiaryDao } from './dao/program-beneficiary.dao.js';
import { ProgramDao } from './dao/program.dao.js';
import { ProgramsService } from './programs.service.js';

const OWN_IES = { id: 'ies-own', name: 'Universidad del Norte' };
const OTHER_IES = { id: 'ies-other', name: 'Universidad del Atlántico' };
const PAGE = { page: 1, limit: 20 };

describe('ProgramsService', () => {
  const scope = { assertIesAccess: vi.fn() };
  let programs: InMemoryProgramDao;
  let beneficiaries: FakeProgramBeneficiaryDao;
  let transactions: FakeTransactionRunner;
  let audit: RecordingAuditLogWriter;
  let service: ProgramsService;

  const createProgram = (
    name: string,
    iesId = OWN_IES.id,
    schedule = ProgramSchedule.DAY,
  ) =>
    service.create({ iesId, name, durationSemesters: 10, schedule }, adminUser);

  beforeEach(async () => {
    scope.assertIesAccess.mockReset().mockResolvedValue(undefined);
    programs = new InMemoryProgramDao();
    programs.addIes(OWN_IES);
    programs.addIes(OTHER_IES);
    beneficiaries = new FakeProgramBeneficiaryDao();
    transactions = new FakeTransactionRunner();
    audit = new RecordingAuditLogWriter();

    const moduleRef = await Test.createTestingModule({
      providers: [
        ProgramsService,
        { provide: ProgramDao, useValue: programs },
        { provide: ProgramBeneficiaryDao, useValue: beneficiaries },
        { provide: TransactionRunner, useValue: transactions },
        { provide: AuditLogWriter, useValue: audit },
        { provide: ScopeService, useValue: scope },
      ],
    }).compile();
    service = moduleRef.get(ProgramsService);
  });

  describe('findReference', () => {
    it('returns the fields another module needs, or null', async () => {
      const created = await createProgram('Ingeniería de Sistemas');

      await expect(service.findReference(created.id)).resolves.toEqual({
        id: created.id,
        iesId: OWN_IES.id,
        active: true,
        durationSemesters: 10,
      });
      await expect(service.findReference('missing')).resolves.toBeNull();
    });
  });

  describe('create', () => {
    it('creates an active program and audits it in the same transaction', async () => {
      const created = await createProgram('Ingeniería de Sistemas');

      expect(created).toMatchObject({
        iesId: OWN_IES.id,
        ies: OWN_IES,
        active: true,
        beneficiaryCount: 0,
      });
      expect(audit.records).toMatchObject([
        {
          action: 'CREATE',
          entity: 'program',
          entityId: created.id,
          iesId: OWN_IES.id,
          userId: adminUser.id,
          userRole: adminUser.role,
          newValue: { name: 'Ingeniería de Sistemas', active: true },
        },
      ]);
      expect(audit.records[0]?.oldValue).toBeUndefined();
      expect(audit.transactions).toEqual([transactions.tx]);
    });

    it('rejects an IES that does not exist', async () => {
      await expect(createProgram('Derecho', 'ies-missing')).rejects.toThrow(
        NotFoundException,
      );
      expect(audit.records).toEqual([]);
    });

    it('rejects the same name and schedule in the IES, ignoring case', async () => {
      await createProgram('Derecho');

      await expect(createProgram('DERECHO')).rejects.toThrow(ConflictException);
      expect(audit.records).toHaveLength(1);
    });

    it('accepts the same name with another schedule or in another IES', async () => {
      await createProgram('Derecho');

      await expect(
        createProgram('Derecho', OWN_IES.id, ProgramSchedule.NIGHT),
      ).resolves.toMatchObject({ schedule: ProgramSchedule.NIGHT });
      await expect(
        createProgram('Derecho', OTHER_IES.id),
      ).resolves.toMatchObject({ iesId: OTHER_IES.id });
    });
  });

  describe('update', () => {
    it('audits the previous and the new value with the reason', async () => {
      const program = await createProgram('Derecho');

      const updated = await service.update(
        program.id,
        { durationSemesters: 9, reason: 'Curriculum reform' },
        adminUser,
      );

      expect(updated.durationSemesters).toBe(9);
      expect(audit.records[1]).toMatchObject({
        action: 'UPDATE',
        reason: 'Curriculum reform',
        oldValue: { durationSemesters: 10 },
        newValue: { durationSemesters: 9 },
      });
    });

    it('rejects taking the name and schedule of another program', async () => {
      await createProgram('Derecho');
      const other = await createProgram('Medicina');

      await expect(
        service.update(other.id, { name: 'derecho' }, adminUser),
      ).rejects.toThrow(ConflictException);
    });

    it('lets a program keep its own name', async () => {
      const program = await createProgram('Derecho');

      await expect(
        service.update(program.id, { name: 'DERECHO' }, adminUser),
      ).resolves.toMatchObject({ name: 'DERECHO' });
    });

    it('answers 404 for a program that does not exist', async () => {
      await expect(
        service.update('missing', { name: 'X' }, adminUser),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateStatus', () => {
    it('deactivates a program and audits the status change', async () => {
      const program = await createProgram('Derecho');

      const updated = await service.updateStatus(
        program.id,
        { active: false, reason: 'No new cohorts' },
        adminUser,
      );

      expect(updated.active).toBe(false);
      expect(audit.records[1]).toMatchObject({
        action: 'STATUS_CHANGE',
        reason: 'No new cohorts',
        oldValue: { active: true },
        newValue: { active: false },
      });
      expect(audit.transactions[1]).toBe(transactions.tx);
    });

    it('rejects a program that already has that status', async () => {
      const program = await createProgram('Derecho');

      await expect(
        service.updateStatus(program.id, { active: true }, adminUser),
      ).rejects.toThrow(ConflictException);
    });

    it('keeps the beneficiary count of a deactivated program', async () => {
      const program = await createProgram('Derecho');
      beneficiaries.set(OWN_IES.id, program.id, 3);

      await expect(
        service.updateStatus(program.id, { active: false }, adminUser),
      ).resolves.toMatchObject({ beneficiaryCount: 3 });
    });
  });

  describe('findAll', () => {
    it('includes the beneficiaries of each program', async () => {
      const program = await createProgram('Derecho');
      beneficiaries.set(OWN_IES.id, program.id, 4);

      const page = await service.findAll(PAGE, adminUser);

      expect(page.data).toMatchObject([
        { id: program.id, beneficiaryCount: 4 },
      ]);
      expect(page.meta).toMatchObject({ total: 1, totalPages: 1 });
    });

    it('filters by IES and status for the program selector', async () => {
      const own = await createProgram('Derecho');
      const inactive = await createProgram('Medicina');
      await service.updateStatus(inactive.id, { active: false }, adminUser);
      await createProgram('Derecho', OTHER_IES.id);

      const page = await service.findAll(
        { ...PAGE, iesId: OWN_IES.id, active: true },
        adminUser,
      );

      expect(page.data.map(({ id }) => id)).toEqual([own.id]);
    });

    it('limits an operator to the programs of its IES', async () => {
      const own = await createProgram('Derecho');
      await createProgram('Medicina', OTHER_IES.id);
      const operator = operatorOf(OWN_IES.id);

      const page = await service.findAll(PAGE, operator);
      const other = await service.findAll(
        { ...PAGE, iesId: OTHER_IES.id },
        operator,
      );

      expect(page.data.map(({ id }) => id)).toEqual([own.id]);
      expect(other.data).toEqual([]);
    });

    it('returns an empty page to a student', async () => {
      await createProgram('Derecho');

      const page = await service.findAll(PAGE, studentOf(OWN_IES.id));

      expect(page).toMatchObject({ data: [], meta: { total: 0 } });
    });
  });

  describe('findOne', () => {
    it('answers 404 outside the scope of the user', async () => {
      const program = await createProgram('Derecho', OTHER_IES.id);
      scope.assertIesAccess.mockRejectedValue(new NotFoundException());

      await expect(
        service.findOne(program.id, operatorOf(OWN_IES.id)),
      ).rejects.toThrow(NotFoundException);
      expect(scope.assertIesAccess).toHaveBeenCalledWith(
        operatorOf(OWN_IES.id),
        OTHER_IES.id,
      );
    });

    it('answers 404 for a program that does not exist', async () => {
      await expect(service.findOne('missing', adminUser)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getKpis', () => {
    beforeEach(async () => {
      const own = await createProgram('Derecho');
      const inactive = await createProgram('Medicina');
      await service.updateStatus(inactive.id, { active: false }, adminUser);
      const other = await createProgram('Derecho', OTHER_IES.id);
      beneficiaries.set(OWN_IES.id, own.id, 5);
      beneficiaries.set(OWN_IES.id, inactive.id, 2);
      beneficiaries.set(OTHER_IES.id, other.id, 7);
    });

    it('counts every IES for the administrator', async () => {
      await expect(service.getKpis({}, adminUser)).resolves.toEqual({
        total: 3,
        active: 2,
        inactive: 1,
        linkedBeneficiaries: 14,
      });
    });

    it('counts only its IES for an operator', async () => {
      await expect(
        service.getKpis({}, operatorOf(OWN_IES.id)),
      ).resolves.toEqual({
        total: 2,
        active: 1,
        inactive: 1,
        linkedBeneficiaries: 7,
      });
    });

    it('counts nothing for a student', async () => {
      await expect(service.getKpis({}, studentOf(OWN_IES.id))).resolves.toEqual(
        {
          total: 0,
          active: 0,
          inactive: 0,
          linkedBeneficiaries: 0,
        },
      );
    });
  });
});
