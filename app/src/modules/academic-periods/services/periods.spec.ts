import { PeriodStatus } from '../../../common/enums/index.js';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FakeTransactionRunner,
  RecordingAuditLogger,
  RecordingEventPublisher,
} from '../../../../test/fakes/recording-ports.js';
import {
  BEFORE_2027_PERIODS,
  startClockAt,
  stopClock,
} from '../../../../test/helpers/program-clock.js';
import { adminUser, operatorOf } from '../../../../test/helpers/users.js';
import { ScopeService } from '../../auth/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import { TransactionRunner } from '../../../common/ports/transaction-runner.js';
import { IesService } from '../../ies/ies.service.js';
import { AcademicPeriodDao } from '../dao/academic-period.dao.js';
import {
  InMemoryAcademicPeriodDao,
  InMemoryPeriodIesConfigDao,
} from '../../../../test/fakes/in-memory-ies-periods.js';
import { PeriodIesConfigDao } from '../dao/period-ies-config.dao.js';
import { AcademicPeriodsService } from './academic-periods.service.js';
import { createPeriodSchema } from '../schemas/create-period.schema.js';
import { PeriodIesService } from './period-ies.service.js';
import { PeriodLifecycleService } from './period-lifecycle.service.js';

const calendar = {
  startDate: new Date('2027-01-15'),
  endDate: new Date('2027-06-10'),
  gradeDeadline: new Date('2027-06-15'),
};

describe('Academic period services', () => {
  const ies = { exists: vi.fn() };
  const scope = { assertIesAccess: vi.fn() };
  let audit: RecordingAuditLogger;
  let events: RecordingEventPublisher;
  let periodDao: AcademicPeriodDao;
  let periods: AcademicPeriodsService;
  let lifecycle: PeriodLifecycleService;
  let periodIes: PeriodIesService;

  const createPeriod = (code = '2027-01') =>
    periods.create({ code, ...calendar }, adminUser);

  const createOpenPeriod = async () =>
    lifecycle.open((await createPeriod()).id, adminUser);

  beforeEach(async () => {
    startClockAt(BEFORE_2027_PERIODS);
    ies.exists.mockReset().mockResolvedValue(true);
    scope.assertIesAccess.mockReset().mockResolvedValue(undefined);
    audit = new RecordingAuditLogger();
    events = new RecordingEventPublisher();

    const moduleRef = await Test.createTestingModule({
      providers: [
        AcademicPeriodsService,
        PeriodLifecycleService,
        PeriodIesService,
        {
          provide: AcademicPeriodDao,
          useClass: InMemoryAcademicPeriodDao,
        },
        {
          provide: PeriodIesConfigDao,
          useClass: InMemoryPeriodIesConfigDao,
        },
        { provide: IesService, useValue: ies },
        { provide: ScopeService, useValue: scope },
        { provide: TransactionRunner, useClass: FakeTransactionRunner },
        { provide: AuditLogger, useValue: audit },
        { provide: EventPublisher, useValue: events },
      ],
    }).compile();
    periodDao = moduleRef.get(AcademicPeriodDao);
    periods = moduleRef.get(AcademicPeriodsService);
    lifecycle = moduleRef.get(PeriodLifecycleService);
    periodIes = moduleRef.get(PeriodIesService);
  });

  afterEach(() => {
    stopClock();
  });

  describe('registration and editing', () => {
    const base = {
      modelId: 'model',
      cutoffOrder: 1,
      startDate: calendar.startDate,
      endDate: calendar.endDate,
    };
    const override = { ...base, iesId: 'A', endDate: new Date('2027-05-01') };

    it('checks model and institution references before storing calendar changes', async () => {
      const period = await createPeriod();
      const targets = vi
        .spyOn(periodDao, 'hasCalendarTargets')
        .mockResolvedValue(false);
      const changes = { gradeCutoffWindows: [base, override] };
      await expect(
        periods.update(period.id, changes, adminUser),
      ).rejects.toThrow(BadRequestException);
      await expect(
        periods.create({ code: 'extra', ...calendar, ...changes }, adminUser),
      ).rejects.toThrow(BadRequestException);
      expect(targets.mock.calls[0].slice(0, 2)).toEqual([['model'], ['A']]);
      expect((await periods.findOne(period.id)).gradeCutoffWindows).toEqual([]);
    });

    it('limits paged calendars to each institution and preserves the global view', async () => {
      await periods.create(
        { code: 'A', ...calendar, gradeCutoffWindows: [base, override] },
        adminUser,
      );
      vi.spyOn(periodDao, 'calendarModels').mockResolvedValue(
        ['A', 'B'].map((iesId) => ({ iesId, modelId: 'model', cutoffs: 1 })),
      );
      const list = async (user: typeof adminUser) =>
        (await periods.findAll({ page: 1, limit: 10 }, user)).data[0]
          .gradeCutoffWindows;
      expect(await list(operatorOf('A'))).toEqual([override]);
      expect(await list(operatorOf('B'))).toEqual([base]);
      expect(await list(operatorOf('C'))).toEqual([]);
      expect(await list(adminUser)).toEqual([base, override]);
    });
    it('keeps the names of self-report windows that have answers', async () => {
      const march = {
        name: 'March',
        startDate: new Date('2027-03-01T05:00:00Z'),
        endDate: new Date('2027-03-31T04:59:59Z'),
      };
      const period = await periods.create(
        { code: 'W', ...calendar, selfReportWindows: [march] },
        adminUser,
      );
      (periodDao as InMemoryAcademicPeriodDao).answeredWindows.set(period.id, [
        'March',
      ]);
      const update = (selfReportWindows: (typeof march)[]) =>
        periods.update(period.id, { selfReportWindows }, adminUser);

      await expect(update([{ ...march, name: 'Marzo' }])).rejects.toThrow(
        ConflictException,
      );
      await expect(update([])).rejects.toThrow(ConflictException);
      const extended = { ...march, endDate: new Date('2027-04-01T04:59:59Z') };
      await expect(update([extended])).resolves.toMatchObject({
        selfReportWindows: [extended],
      });
    });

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
          { endDate: new Date('2027-06-16') },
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
          gradeDeadline: new Date('2027-12-20'),
        },
        adminUser,
      );

      const list = (query = {}) =>
        periods.findAll({ page: 1, limit: 20, ...query });

      await expect(list()).resolves.toMatchObject({
        data: [second, first],
        meta: { total: 2, totalPages: 1 },
      });
      await expect(list({ search: '-01' })).resolves.toMatchObject({
        data: [first],
      });
      await expect(list({ status: PeriodStatus.OPEN })).resolves.toMatchObject({
        data: [],
        meta: { total: 0 },
      });
      await expect(
        periods.findAll({ page: 2, limit: 1 }),
      ).resolves.toMatchObject({
        data: [first],
        meta: { page: 2, total: 2, hasPrev: true, hasNext: false },
      });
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
        {
          reason: 'Correction',
          gradeDeadline: new Date('2027-06-20'),
          endDate: new Date('2027-06-19'),
        },
        adminUser,
      );

      expect(reopened).toMatchObject({
        status: PeriodStatus.OPEN,
        gradeDeadline: new Date('2027-06-20'),
        endDate: new Date('2027-06-19'),
      });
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
        lifecycle.reopen(
          id,
          { reason: 'X', gradeDeadline: new Date('2027-06-20') },
          adminUser,
        ),
      ).rejects.toThrow(ConflictException);
      await lifecycle.open(id, adminUser);
      await expect(lifecycle.open(id, adminUser)).rejects.toThrow(
        ConflictException,
      );
      expect(events.events).toHaveLength(1);
    });

    it('requires future coherent dates when reopening', async () => {
      const { id } = await createOpenPeriod();
      await lifecycle.close(id, {}, adminUser);

      await expect(
        lifecycle.reopen(
          id,
          { reason: 'Correction', gradeDeadline: new Date('2020-01-01') },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        lifecycle.reopen(
          id,
          {
            reason: 'Correction',
            gradeDeadline: new Date('2027-06-10'),
          },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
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
        endDate: '2027-06-10',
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

    it('requests and approves closure once for an IES and blocks its grades', async () => {
      const { id } = await createOpenPeriod();
      const key = { periodId: id, iesId: 'ies-1' };
      const operator = operatorOf('ies-1');

      const requested = await periodIes.requestClosure(
        key,
        { reason: 'Done' },
        operator,
      );
      expect(requested).toMatchObject({
        closed: false,
        closureRequestReason: 'Done',
        closureRequestedById: operator.id,
      });
      const closed = await periodIes.approveClosure(key, {}, adminUser);

      expect(closed).toMatchObject({ closed: true, closingReason: 'Done' });
      // Rejecting an approved request would erase who asked for the closure.
      await expect(
        periodIes.rejectClosure(key, { reason: 'Too late' }, adminUser),
      ).rejects.toThrow(ConflictException);
      expect(audit.entries.slice(-2)).toMatchObject([
        {
          action: 'STATUS_CHANGE',
          iesId: 'ies-1',
          userId: operator.id,
        },
        {
          action: 'STATUS_CHANGE',
          iesId: 'ies-1',
          userId: adminUser.id,
        },
      ]);
      await expect(
        periodIes.canWriteGrades(key, calendar.startDate),
      ).resolves.toBe(false);
      await expect(periodIes.requestClosure(key, {}, operator)).rejects.toThrow(
        ConflictException,
      );
      await expect(extend(id, '2027-06-25')).rejects.toThrow(ConflictException);
    });

    it('does not close while active students have an open tracking record', async () => {
      const { id } = await createOpenPeriod();
      const key = { periodId: id, iesId: 'ies-1' };
      await periodIes.requestClosure(key, {}, operatorOf('ies-1'));
      const saved = audit.entries.length;
      const { pendingTracking } = periodDao as InMemoryAcademicPeriodDao;
      pendingTracking.set(null, 3).set('ies-1', 2);

      await expect(lifecycle.close(id, {}, adminUser)).rejects.toThrow(
        '3 active student(s)',
      );
      await expect(
        periodIes.approveClosure(key, {}, adminUser),
      ).rejects.toThrow('2 active student(s)');
      expect(audit.entries).toHaveLength(saved);

      // Another IES still has pending records; this one can close.
      pendingTracking.delete('ies-1');
      await expect(
        periodIes.approveClosure(key, {}, adminUser),
      ).resolves.toMatchObject({ closed: true });
    });

    it('locks the period before reading it when approving a closure', async () => {
      const { id } = await createOpenPeriod();
      const key = { periodId: id, iesId: 'ies-1' };
      await periodIes.requestClosure(key, {}, operatorOf('ies-1'));
      const calls: string[] = [];
      vi.spyOn(periodDao, 'lockForChange').mockImplementationOnce(
        async (periodId) => {
          calls.push(`lock ${periodId}`);
        },
      );
      const findById = periodDao.findById.bind(periodDao);
      vi.spyOn(periodDao, 'findById').mockImplementation(
        async (periodId, tx) => {
          calls.push(`read ${periodId}`);
          return findById(periodId, tx);
        },
      );

      await periodIes.approveClosure(key, {}, adminUser);

      expect(calls.slice(0, 2)).toEqual([`lock ${id}`, `read ${id}`]);
    });

    it('only allows scoped operators to request closure on an OPEN period', async () => {
      const { id } = await createPeriod();
      const key = { periodId: id, iesId: 'ies-1' };

      await expect(
        periodIes.requestClosure(key, {}, adminUser),
      ).rejects.toThrow();
      scope.assertIesAccess.mockRejectedValueOnce(new NotFoundException());
      await expect(
        periodIes.requestClosure(key, {}, operatorOf('other')),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects a pending closure request with a reason and permits another request', async () => {
      const { id } = await createOpenPeriod();
      const key = { periodId: id, iesId: 'ies-1' };
      const operator = operatorOf('ies-1');
      await periodIes.requestClosure(key, {}, operator);
      await expect(periodIes.requestClosure(key, {}, operator)).rejects.toThrow(
        ConflictException,
      );
      await periodIes.rejectClosure(
        key,
        { reason: 'Still working' },
        adminUser,
      );
      const requested = await periodIes.requestClosure(key, {}, operator);
      expect(requested.closureRequestedAt).toBeInstanceOf(Date);
      expect(audit.entries.slice(-2)).toMatchObject([
        { action: 'STATUS_CHANGE', reason: 'Still working' },
        { action: 'STATUS_CHANGE', userId: operator.id },
      ]);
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
