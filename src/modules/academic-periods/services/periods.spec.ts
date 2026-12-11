import { PeriodStatus } from '../../../common/enums/index.js';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeTransactionRunner,
  RecordingAuditLogWriter,
  RecordingEventPublisher,
} from '../../../../test/support/recording-ports.js';
import { adminUser, operatorOf } from '../../../../test/support/users.js';
import { ScopeService } from '../../auth/index.js';
import { AuditLogWriter } from '../../../common/ports/audit-log-writer.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import { TransactionRunner } from '../../../common/ports/transaction-runner.js';
import { IesService } from '../../ies/ies.service.js';
import { AcademicPeriodsRepository } from '../repositories/academic-periods.repository.js';
import { InMemoryAcademicPeriodsRepository } from '../../../../test/support/in-memory/in-memory-academic-periods.repository.js';
import { InMemoryPeriodIesConfigRepository } from '../../../../test/support/in-memory/in-memory-period-ies-config.repository.js';
import { PeriodIesConfigRepository } from '../repositories/period-ies-config.repository.js';
import { AcademicPeriodsService } from './academic-periods.service.js';
import { createPeriodSchema } from '../schemas/create-period.schema.js';
import { PeriodIesService } from './period-ies.service.js';
import { PeriodLifecycleService } from './period-lifecycle.service.js';

const calendar = {
  startDate: new Date('2027-01-15'),
  endDate: new Date('2027-06-30'),
  gradeDeadline: new Date('2027-06-15'),
};

describe('Academic period services', () => {
  const ies = { exists: vi.fn() };
  const scope = { assertIesAccess: vi.fn() };
  let audit: RecordingAuditLogWriter;
  let events: RecordingEventPublisher;
  let periods: AcademicPeriodsService;
  let lifecycle: PeriodLifecycleService;
  let periodIes: PeriodIesService;

  const createPeriod = (code = '2027-01') =>
    periods.create({ code, ...calendar }, adminUser);

  const createOpenPeriod = async () =>
    lifecycle.open((await createPeriod()).id, adminUser);

  beforeEach(async () => {
    ies.exists.mockReset().mockResolvedValue(true);
    scope.assertIesAccess.mockReset().mockResolvedValue(undefined);
    audit = new RecordingAuditLogWriter();
    events = new RecordingEventPublisher();

    const moduleRef = await Test.createTestingModule({
      providers: [
        AcademicPeriodsService,
        PeriodLifecycleService,
        PeriodIesService,
        {
          provide: AcademicPeriodsRepository,
          useClass: InMemoryAcademicPeriodsRepository,
        },
        {
          provide: PeriodIesConfigRepository,
          useClass: InMemoryPeriodIesConfigRepository,
        },
        { provide: IesService, useValue: ies },
        { provide: ScopeService, useValue: scope },
        { provide: TransactionRunner, useClass: FakeTransactionRunner },
        { provide: AuditLogWriter, useValue: audit },
        { provide: EventPublisher, useValue: events },
      ],
    }).compile();
    periods = moduleRef.get(AcademicPeriodsService);
    lifecycle = moduleRef.get(PeriodLifecycleService);
    periodIes = moduleRef.get(PeriodIesService);
  });

  describe('registration and editing', () => {
    it('creates the period as SCHEDULED and audits it', async () => {
      const period = await createPeriod();

      expect(period).toMatchObject({
        status: PeriodStatus.SCHEDULED,
        gradeCutoffWindows: [],
        selfReportWindows: [],
      });
      expect(audit.entries).toMatchObject([
        { action: 'CREATE', userId: adminUser.id, entityId: period.id },
      ]);
    });

    it('rejects a duplicated code, ignoring case', async () => {
      await createPeriod('2027-a');
      const other = await createPeriod('2027-b');

      await expect(createPeriod('2027-A')).rejects.toThrow(ConflictException);
      await expect(
        periods.update(other.id, { code: '2027-A' }, adminUser),
      ).rejects.toThrow(ConflictException);
    });

    it('checks the calendar that results from a partial edit', async () => {
      const period = await createPeriod();

      await expect(
        periods.update(
          period.id,
          { endDate: new Date('2027-06-01') },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('locks the dates, but not the code, of a CLOSED period', async () => {
      const { id } = await createOpenPeriod();
      await lifecycle.close(id, {}, adminUser);

      await expect(
        periods.update(
          id,
          { gradeDeadline: new Date('2027-06-20') },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);
      await expect(
        periods.update(id, { code: '2027-1' }, adminUser),
      ).resolves.toMatchObject({ code: '2027-1', status: PeriodStatus.CLOSED });
    });

    it('filters by status and code, most recent first', async () => {
      const first = await createPeriod('2027-01');
      const second = await periods.create(
        {
          code: '2027-02',
          startDate: new Date('2027-07-15'),
          endDate: new Date('2027-12-15'),
          gradeDeadline: new Date('2027-12-01'),
        },
        adminUser,
      );

      await expect(periods.findAll({})).resolves.toEqual([second, first]);
      await expect(periods.findAll({ search: '-01' })).resolves.toEqual([
        first,
      ]);
      await expect(
        periods.findAll({ status: PeriodStatus.OPEN }),
      ).resolves.toEqual([]);
    });

    it('answers 404 when the period does not exist', async () => {
      await expect(periods.findOne('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('lifecycle', () => {
    it('publishes an event when the period opens', async () => {
      const period = await createOpenPeriod();

      expect(events.events).toEqual([
        {
          name: 'academic-period.opened',
          payload: {
            periodId: period.id,
            code: period.code,
            userId: adminUser.id,
            openedAt: expect.any(Date),
          },
        },
      ]);
    });

    it('closes and reopens, auditing the reason', async () => {
      const { id } = await createOpenPeriod();

      await lifecycle.close(id, { reason: 'End' }, adminUser);
      const reopened = await lifecycle.reopen(
        id,
        { reason: 'Correction' },
        adminUser,
      );

      expect(reopened.status).toBe(PeriodStatus.OPEN);
      expect(audit.entries.slice(-2)).toMatchObject([
        { action: 'STATUS_CHANGE', reason: 'End' },
        { action: 'PERIOD_REOPEN', reason: 'Correction' },
      ]);
    });

    it('rejects transitions from the wrong status', async () => {
      const { id } = await createPeriod();

      await expect(lifecycle.close(id, {}, adminUser)).rejects.toThrow(
        ConflictException,
      );
      await expect(
        lifecycle.reopen(id, { reason: 'X' }, adminUser),
      ).rejects.toThrow(ConflictException);
      await lifecycle.open(id, adminUser);
      await expect(lifecycle.open(id, adminUser)).rejects.toThrow(
        ConflictException,
      );
      expect(events.events).toHaveLength(1);
    });
  });

  describe('exceptions per IES', () => {
    const extend = (periodId: string, date: string) =>
      periodIes.extendDeadline(
        { periodId, iesId: 'ies-1' },
        { newDeadline: new Date(date), reason: 'Request' },
        adminUser,
      );

    it('extends the deadline only for that IES', async () => {
      const { id } = await createOpenPeriod();
      await extend(id, '2027-06-25');
      const afterOrdinaryDeadline = new Date('2027-06-20');

      await expect(
        periodIes.canWriteGrades(
          { periodId: id, iesId: 'ies-1' },
          afterOrdinaryDeadline,
        ),
      ).resolves.toBe(true);
      await expect(
        periodIes.canWriteGrades(
          { periodId: id, iesId: 'ies-2' },
          afterOrdinaryDeadline,
        ),
      ).resolves.toBe(false);
    });

    it('lets the IES write grades during the whole deadline day', async () => {
      const dates = createPeriodSchema.parse({
        code: '2027-02',
        startDate: '2027-01-15',
        endDate: '2027-06-30',
        gradeDeadline: '2027-06-15',
      });
      const created = await periods.create(dates, adminUser);
      await lifecycle.open(created.id, adminUser);
      const key = { periodId: created.id, iesId: 'ies-1' };

      await expect(
        periodIes.canWriteGrades(key, new Date('2027-06-15T23:00:00-05:00')),
      ).resolves.toBe(true);
      await expect(
        periodIes.canWriteGrades(key, new Date('2027-06-16T00:00:00-05:00')),
      ).resolves.toBe(false);
    });

    it('requires a date later than the current deadline', async () => {
      const { id } = await createOpenPeriod();

      await expect(extend(id, '2027-06-15')).rejects.toThrow(
        BadRequestException,
      );
      await extend(id, '2027-06-25');
      await expect(extend(id, '2027-06-20')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('rejects an extension once the period is closed', async () => {
      const { id } = await createOpenPeriod();
      await lifecycle.close(id, {}, adminUser);

      await expect(extend(id, '2027-06-25')).rejects.toThrow(ConflictException);
    });

    it('closes the period once for an IES and blocks its grades', async () => {
      const { id } = await createOpenPeriod();
      const key = { periodId: id, iesId: 'ies-1' };
      const operator = operatorOf('ies-1');

      const closed = await periodIes.close(key, { reason: 'Done' }, operator);

      expect(closed).toMatchObject({ closed: true, closingReason: 'Done' });
      expect(audit.entries.at(-1)).toMatchObject({
        action: 'STATUS_CHANGE',
        iesId: 'ies-1',
        userId: operator.id,
      });
      await expect(
        periodIes.canWriteGrades(key, calendar.startDate),
      ).resolves.toBe(false);
      await expect(periodIes.close(key, {}, operator)).rejects.toThrow(
        ConflictException,
      );
      await expect(extend(id, '2027-06-25')).rejects.toThrow(ConflictException);
    });

    it('only closes an OPEN period within the scope of the user', async () => {
      const { id } = await createPeriod();
      const key = { periodId: id, iesId: 'ies-1' };

      await expect(periodIes.close(key, {}, adminUser)).rejects.toThrow(
        ConflictException,
      );
      scope.assertIesAccess.mockRejectedValueOnce(new NotFoundException());
      await expect(
        periodIes.close(key, {}, operatorOf('other')),
      ).rejects.toThrow(NotFoundException);
    });

    it('answers 404 when the IES does not exist', async () => {
      const { id } = await createOpenPeriod();
      ies.exists.mockResolvedValue(false);

      await expect(extend(id, '2027-06-25')).rejects.toThrow(NotFoundException);
    });

    it('does not accept grades for a missing or unopened period', async () => {
      const { id } = await createPeriod();

      for (const periodId of ['missing', id]) {
        await expect(
          periodIes.canWriteGrades(
            { periodId, iesId: 'ies-1' },
            calendar.startDate,
          ),
        ).resolves.toBe(false);
      }
    });
  });
});
