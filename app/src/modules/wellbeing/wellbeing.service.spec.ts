import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BeneficiaryStatus,
  PeriodStatus,
  WellbeingCorrectionReason,
  TrackingRecordStatus,
  WellbeingDimension,
  WellbeingLevel,
  WellbeingScale,
} from '../../common/enums/index.js';
import type { AuthUser } from '../../common/decorators/index.js';
import { InMemoryTrackingRecordDao } from '../../../test/support/in-memory-tracking.js';
import { InMemoryWellbeingIndicatorDao } from '../../../test/support/in-memory-wellbeing.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
  RecordingEventPublisher,
} from '../../../test/support/recording-ports.js';
import { adminUser, operatorOf } from '../../../test/support/users.js';
import { TrackingContextService } from '../academic-tracking/services/tracking-context.service.js';
import { WellbeingService } from './wellbeing.service.js';
import { WELLBEING_INDICATOR_CHANGED_EVENT } from './wellbeing.types.js';

const SENSITIVE_NOTE = 'Sleeps four hours a night since the move';
const operator = operatorOf('ies-1');
const otherOperator = operatorOf('ies-2');

/** Scope of the operators: only their IES; everyone else passes. */
const scope = {
  assertStudentAccess: async (
    user: AuthUser,
    student: { iesId: string },
  ): Promise<void> => {
    if (user.scope.type === 'IES' && user.scope.iesId !== student.iesId) {
      throw new NotFoundException();
    }
  },
};

describe('WellbeingService', () => {
  let trackingDao: InMemoryTrackingRecordDao;
  let indicators: InMemoryWellbeingIndicatorDao;
  let transactions: FakeTenantTransactionRunner;
  let audit: RecordingAuditLogger;
  let events: RecordingEventPublisher;
  let periodStatus: PeriodStatus;
  let service: WellbeingService;
  let recordId: string;

  const physicalHealth = {
    dimension: WellbeingDimension.WELLBEING,
    indicator: 'PHYSICAL_HEALTH' as const,
    scale: WellbeingScale.LEVEL,
    value: WellbeingLevel.MEDIUM,
    notes: SENSITIVE_NOTE,
  };

  beforeEach(async () => {
    trackingDao = new InMemoryTrackingRecordDao();
    indicators = new InMemoryWellbeingIndicatorDao(trackingDao);
    transactions = new FakeTenantTransactionRunner();
    audit = new RecordingAuditLogger();
    events = new RecordingEventPublisher();
    periodStatus = PeriodStatus.OPEN;

    trackingDao.seedBeneficiary({
      id: 'ben-1',
      iesId: 'ies-1',
      programId: 'prog-1',
      currentSemester: 2,
      status: BeneficiaryStatus.ACTIVE,
      fullName: 'Test Student',
      documentNumber: 'DOC-1',
      programName: 'Systems',
    });
    const bundle = await trackingDao.create({
      iesId: 'ies-1',
      beneficiaryId: 'ben-1',
      periodId: 'period-1',
      programId: 'prog-1',
      semester: 2,
      versionId: 'ver-1',
    });
    recordId = bundle.record.id;

    const context = new TrackingContextService(
      trackingDao,
      {} as never,
      {} as never,
      {
        findOne: async () => ({ code: '2027-1', status: periodStatus }),
      } as never,
      {} as never,
      { evaluateAcademicRisk: vi.fn().mockResolvedValue(undefined) },
      scope as never,
      transactions,
      new RecordingEventPublisher(),
    );
    service = new WellbeingService(context, indicators, audit, events);
  });

  describe('register', () => {
    it('stores the value with its scale and the user, audits it in the transaction and publishes it after', async () => {
      const saved = await service.register(recordId, physicalHealth, operator);

      expect(saved).toMatchObject({
        trackingRecordId: recordId,
        beneficiaryId: 'ben-1',
        periodId: 'period-1',
        iesId: 'ies-1',
        scale: WellbeingScale.LEVEL,
        value: 'MEDIUM',
        notes: SENSITIVE_NOTE,
        registeredById: operator.id,
        updatedById: operator.id,
      });
      expect(transactions.iesIds).toEqual(['ies-1']);
      expect(audit.transactions).toEqual([transactions.tx]);
      expect(audit.entries[0]).toMatchObject({
        action: 'CREATE',
        entity: 'WellbeingIndicator',
        entityId: saved.id,
        iesId: 'ies-1',
        studentId: 'ben-1',
        oldValue: null,
        newValue: {
          indicator: 'PHYSICAL_HEALTH',
          scale: 'LEVEL',
          value: 'MEDIUM',
          hasNotes: true,
        },
      });
      expect(events.events).toEqual([
        {
          name: WELLBEING_INDICATOR_CHANGED_EVENT,
          payload: {
            indicatorId: saved.id,
            iesId: 'ies-1',
            beneficiaryId: 'ben-1',
            periodId: 'period-1',
            trackingRecordId: recordId,
            dimension: 'WELLBEING',
            indicator: 'PHYSICAL_HEALTH',
            scale: 'LEVEL',
            value: 'MEDIUM',
            change: 'REGISTERED',
            userId: operator.id,
            updatedAt: saved.updatedAt.toISOString(),
          },
        },
      ]);
    });

    it('never puts the observation in the audit log or the event', async () => {
      await service.register(recordId, physicalHealth, operator);
      expect(JSON.stringify(audit.entries)).not.toContain(SENSITIVE_NOTE);
      expect(JSON.stringify(events.events)).not.toContain(SENSITIVE_NOTE);
    });

    it('keeps NUMERIC values as integers in the event', async () => {
      await service.register(
        recordId,
        {
          dimension: WellbeingDimension.LIFE_PROJECT,
          indicator: 'ACTION_PLAN',
          scale: WellbeingScale.NUMERIC,
          value: 4,
        },
        operator,
      );
      expect(events.events[0]?.payload).toMatchObject({
        scale: 'NUMERIC',
        value: 4,
      });
    });

    it('rejects a second value for the same indicator (409) without auditing it', async () => {
      await service.register(recordId, physicalHealth, operator);
      await expect(
        service.register(recordId, physicalHealth, operator),
      ).rejects.toThrow(ConflictException);
      expect(audit.entries).toHaveLength(1);
      expect(events.events).toHaveLength(1);
    });

    it.each([
      TrackingRecordStatus.CLOSURE_REQUESTED,
      TrackingRecordStatus.CLOSED,
    ])('rejects a record in status %s (409)', async (status) => {
      await trackingDao.updateStatus('ies-1', recordId, { status });
      await expect(
        service.register(recordId, physicalHealth, operator),
      ).rejects.toThrow(ConflictException);
      expect(audit.entries).toEqual([]);
      expect(events.events).toEqual([]);
    });

    it('accepts a record returned for correction', async () => {
      await trackingDao.updateStatus('ies-1', recordId, {
        status: TrackingRecordStatus.CORRECTION_PENDING,
      });
      await expect(
        service.register(recordId, physicalHealth, operator),
      ).resolves.toMatchObject({ value: 'MEDIUM' });
    });

    it('rejects a closed period (409) before opening the transaction', async () => {
      periodStatus = PeriodStatus.CLOSED;
      await expect(
        service.register(recordId, physicalHealth, operator),
      ).rejects.toThrow(ConflictException);
      expect(transactions.iesIds).toEqual([]);
    });

    it.each([
      ['globally', { globallyClosed: true, closedForIes: false }],
      ['for the IES', { globallyClosed: false, closedForIes: true }],
    ])(
      'rejects a period closed %s under the lock (409), without writing or auditing',
      async (_case, state) => {
        indicators.periodStates.set('period-1', state);
        await expect(
          service.register(recordId, physicalHealth, operator),
        ).rejects.toThrow(ConflictException);
        expect(
          await indicators.findByIndicator(
            'ies-1',
            recordId,
            'PHYSICAL_HEALTH',
          ),
        ).toBeNull();
        expect(audit.entries).toEqual([]);
        expect(events.events).toEqual([]);
      },
    );

    it('answers 404 for a record of another IES and for an unknown record', async () => {
      await expect(
        service.register(recordId, physicalHealth, otherOperator),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.register('missing-record', physicalHealth, operator),
      ).rejects.toThrow(NotFoundException);
      expect(transactions.iesIds).toEqual([]);
    });

    it('does not publish when the audit entry fails', async () => {
      vi.spyOn(audit, 'record').mockRejectedValueOnce(new Error('audit down'));
      await expect(
        service.register(recordId, physicalHealth, operator),
      ).rejects.toThrow('audit down');
      expect(events.events).toEqual([]);
    });

    it('returns the saved value when publishing the event fails', async () => {
      vi.spyOn(events, 'publish').mockRejectedValueOnce(new Error('bus down'));
      await expect(
        service.register(recordId, physicalHealth, operator),
      ).resolves.toMatchObject({ value: 'MEDIUM' });
    });
  });

  describe('correct', () => {
    let indicatorId: string;

    beforeEach(async () => {
      indicatorId = (await service.register(recordId, physicalHealth, operator))
        .id;
      audit.entries.length = 0;
      events.events.length = 0;
    });

    it('audits the previous and the new value with the reason and publishes the correction', async () => {
      const corrected = await service.correct(
        recordId,
        indicatorId,
        {
          scale: WellbeingScale.NUMERIC,
          value: 2,
          reason: WellbeingCorrectionReason.WRONG_SCALE,
        },
        operator,
      );

      expect(corrected).toMatchObject({
        scale: 'NUMERIC',
        value: '2',
        notes: SENSITIVE_NOTE,
        registeredById: operator.id,
      });
      expect(audit.entries[0]).toMatchObject({
        action: 'UPDATE',
        reason: 'WRONG_SCALE',
        oldValue: { scale: 'LEVEL', value: 'MEDIUM', hasNotes: true },
        newValue: {
          scale: 'NUMERIC',
          value: 2,
          hasNotes: true,
          notesChanged: false,
        },
      });
      expect(events.events[0]?.payload).toMatchObject({
        change: 'CORRECTED',
        scale: 'NUMERIC',
        value: 2,
      });
    });

    it('audits a change of the observation without its text and without publishing', async () => {
      await service.correct(
        recordId,
        indicatorId,
        { notes: 'Another private remark' },
        operator,
      );
      expect(audit.entries[0]?.newValue).toMatchObject({ notesChanged: true });
      expect(JSON.stringify(audit.entries)).not.toContain('private remark');
      expect(events.events).toEqual([]);
    });

    it('removes the observation with notes: null', async () => {
      const corrected = await service.correct(
        recordId,
        indicatorId,
        { notes: null },
        operator,
      );
      expect(corrected.notes).toBeNull();
      expect(audit.entries[0]?.newValue).toMatchObject({ hasNotes: false });
    });

    it('does nothing when the correction repeats the current value', async () => {
      const result = await service.correct(
        recordId,
        indicatorId,
        { scale: WellbeingScale.LEVEL, value: WellbeingLevel.MEDIUM },
        operator,
      );
      expect(result.value).toBe('MEDIUM');
      expect(audit.entries).toEqual([]);
      expect(events.events).toEqual([]);
    });

    it('refuses rows registered before the scales existed (409)', async () => {
      const legacy = await indicators.seedLegacy({
        trackingRecordId: recordId,
        dimension: WellbeingDimension.WELLBEING,
        indicator: 'motivation',
        value: 'HIGH',
      });
      await expect(
        service.correct(
          recordId,
          legacy.id,
          { scale: WellbeingScale.LEVEL, value: WellbeingLevel.LOW },
          operator,
        ),
      ).rejects.toThrow(ConflictException);
      expect(audit.entries).toEqual([]);
    });

    it('answers 404 for an indicator of another record', async () => {
      const other = await trackingDao.create({
        iesId: 'ies-1',
        beneficiaryId: 'ben-1',
        periodId: 'period-2',
        programId: 'prog-1',
        semester: 3,
        versionId: 'ver-1',
      });
      await expect(
        service.correct(
          other.record.id,
          indicatorId,
          { notes: null },
          operator,
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('rejects a correction once the IES closed the period (409)', async () => {
      indicators.periodStates.set('period-1', {
        globallyClosed: false,
        closedForIes: true,
      });
      await expect(
        service.correct(recordId, indicatorId, { notes: null }, operator),
      ).rejects.toThrow(ConflictException);
      expect(audit.entries).toEqual([]);
    });

    it('rejects a closed record (409)', async () => {
      await trackingDao.updateStatus('ies-1', recordId, {
        status: TrackingRecordStatus.CLOSED,
      });
      await expect(
        service.correct(recordId, indicatorId, { notes: null }, operator),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('queries', () => {
    it('lists the record by dimension and indicator, with page metadata', async () => {
      await service.register(
        recordId,
        {
          dimension: WellbeingDimension.LIFE_PROJECT,
          indicator: 'GOALS_MOTIVATION',
          scale: WellbeingScale.NUMERIC,
          value: 5,
        },
        operator,
      );
      await service.register(recordId, physicalHealth, operator);

      const page = await service.listForRecord(
        recordId,
        { page: 1, limit: 20 },
        operator,
      );
      expect(page.data.map((item) => item.indicator)).toEqual([
        'PHYSICAL_HEALTH',
        'GOALS_MOTIVATION',
      ]);
      expect(page.meta).toMatchObject({ total: 2, totalPages: 1 });
    });

    it('filters the history of a beneficiary and keeps the newest first', async () => {
      const second = await trackingDao.create({
        iesId: 'ies-1',
        beneficiaryId: 'ben-1',
        periodId: 'period-2',
        programId: 'prog-1',
        semester: 3,
        versionId: 'ver-1',
      });
      await service.register(recordId, physicalHealth, operator);
      await service.register(second.record.id, physicalHealth, operator);

      const all = await service.listHistory(
        'ben-1',
        { page: 1, limit: 20 },
        operator,
      );
      expect(all.data.map((item) => item.periodId)).toEqual([
        'period-2',
        'period-1',
      ]);

      const filtered = await service.listHistory(
        'ben-1',
        { page: 1, limit: 20, periodId: 'period-1' },
        operator,
      );
      expect(filtered.data.map((item) => item.periodId)).toEqual(['period-1']);
    });

    it('answers 404 outside the scope, for the record, one indicator and the history', async () => {
      const saved = await service.register(recordId, physicalHealth, operator);
      await expect(
        service.listForRecord(recordId, { page: 1, limit: 20 }, otherOperator),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.findOne(recordId, saved.id, otherOperator),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.listHistory('ben-1', { page: 1, limit: 20 }, otherOperator),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.findOne(recordId, saved.id, adminUser),
      ).resolves.toMatchObject({ id: saved.id });
    });

    it('answers 404 for an unknown indicator of an accessible record', async () => {
      await expect(
        service.findOne(recordId, 'missing', operator),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
