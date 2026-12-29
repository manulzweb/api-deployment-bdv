import { describe, expect, it, vi } from 'vitest';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import { InProcessEventPublisher } from '../../../common/ports/in-process-event-publisher.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import { ACADEMIC_PERIOD_OPENED_EVENT } from '../../academic-periods/academic-periods.types.js';
import {
  InMemoryEffectiveGradingModelDao,
  InMemoryTrackingRecordDao,
} from '../../../../test/fakes/in-memory-tracking.js';
import {
  FakeTenantTransactionRunner,
  RecordingAuditLogger,
} from '../../../../test/fakes/recording-ports.js';
import { TrackingGenerationService } from '../services/tracking-generation.service.js';
import { TrackingEventsListener } from './tracking-events.listener.js';

describe('TrackingEventsListener', () => {
  function setup() {
    const bus = new InProcessEventPublisher();
    const trackingDao = new InMemoryTrackingRecordDao();
    const effectiveModels = new InMemoryEffectiveGradingModelDao();
    const transactions = new FakeTenantTransactionRunner();
    const audit = new RecordingAuditLogger();
    const canWriteGrades = vi.fn().mockResolvedValue(true);

    trackingDao.seedIes({ id: 'ies-1', schemaName: 'ies_1' });
    trackingDao.seedIes({ id: 'ies-2', schemaName: 'ies_2' });
    trackingDao.seedBeneficiary({
      id: 'ben-active-1',
      iesId: 'ies-1',
      programId: 'prog-1',
      currentSemester: 2,
      status: BeneficiaryStatus.ACTIVE,
      fullName: 'Active One',
      documentNumber: '1001',
      programName: 'Engineering',
    });
    trackingDao.seedBeneficiary({
      id: 'ben-active-2',
      iesId: 'ies-1',
      programId: 'prog-2',
      currentSemester: 4,
      status: BeneficiaryStatus.ACTIVE,
      fullName: 'Active Two',
      documentNumber: '1002',
      programName: 'Medicine',
    });
    trackingDao.seedBeneficiary({
      id: 'ben-deferred',
      iesId: 'ies-1',
      programId: 'prog-1',
      currentSemester: 3,
      status: BeneficiaryStatus.SUSPENDED,
      fullName: 'Deferred Student',
      documentNumber: '1003',
      programName: 'Engineering',
    });
    trackingDao.seedBeneficiary({
      id: 'ben-ies2',
      iesId: 'ies-2',
      programId: 'prog-3',
      currentSemester: 1,
      status: BeneficiaryStatus.ACTIVE,
      fullName: 'Closed IES Student',
      documentNumber: '2001',
      programName: 'Law',
    });

    const periodStart = new Date('2027-02-01T05:00:00Z');
    effectiveModels.registerPeriod('period-1', periodStart);
    effectiveModels.assign({
      iesId: 'ies-1',
      programId: null,
      versionId: 'ver-default',
      fromPeriodId: 'period-1',
      toPeriodId: null,
    });
    effectiveModels.assign({
      iesId: 'ies-1',
      programId: 'prog-2',
      versionId: 'ver-medicine',
      fromPeriodId: 'period-1',
      toPeriodId: null,
    });
    effectiveModels.assign({
      iesId: 'ies-2',
      programId: null,
      versionId: 'ver-ies2',
      fromPeriodId: 'period-1',
      toPeriodId: null,
    });

    const generation = new TrackingGenerationService(
      trackingDao,
      trackingDao,
      effectiveModels,
      transactions,
      audit,
    );
    const listener = new TrackingEventsListener(
      bus,
      trackingDao,
      { canWriteGrades } as never,
      generation,
    );
    listener.onModuleInit();

    return { bus, trackingDao, canWriteGrades, audit, listener };
  }

  it('generates records asynchronously in background, audits creations, skips closed IES and is idempotent', async () => {
    const { bus, trackingDao, canWriteGrades, audit, listener } = setup();
    canWriteGrades.mockImplementation(
      async ({ iesId }: { iesId: string }) => iesId === 'ies-1',
    );

    const event = {
      periodId: 'period-1',
      code: '2027-1',
      userId: 'admin-1',
      openedAt: new Date(),
    };
    await bus.publish(ACADEMIC_PERIOD_OPENED_EVENT, event);
    await listener.waitForPending();

    const first = await trackingDao.findByBeneficiaryAndPeriod(
      'ies-1',
      'ben-active-1',
      'period-1',
    );
    const second = await trackingDao.findByBeneficiaryAndPeriod(
      'ies-1',
      'ben-active-2',
      'period-1',
    );
    const deferred = await trackingDao.findByBeneficiaryAndPeriod(
      'ies-1',
      'ben-deferred',
      'period-1',
    );
    const closedIesStudent = await trackingDao.findByBeneficiaryAndPeriod(
      'ies-2',
      'ben-ies2',
      'period-1',
    );

    expect(first?.record.versionId).toBe('ver-default');
    expect(second?.record.versionId).toBe('ver-medicine');
    expect(deferred).toBeNull();
    expect(closedIesStudent).toBeNull();
    expect(audit.entries).toHaveLength(2);
    expect(
      audit.entries.every((entry) => entry.action === AuditAction.CREATE),
    ).toBe(true);

    // Publishing again does not duplicate records or audit entries.
    const duplicateRunCount = await listener.generateForPeriod(event);
    expect(duplicateRunCount).toBe(0);
    expect(audit.entries).toHaveLength(2);
  });

  it('does not block event publishing when an IES lookup is slow', async () => {
    const { bus, trackingDao, listener } = setup();
    let releaseLookup: (() => void) | undefined;
    vi.spyOn(trackingDao, 'findAllIesWithSchemas').mockImplementation(
      () =>
        new Promise((resolve) => {
          releaseLookup = () => resolve([{ id: 'ies-1', schemaName: 'ies_1' }]);
        }),
    );

    await bus.publish(ACADEMIC_PERIOD_OPENED_EVENT, {
      periodId: 'period-1',
      code: '2027-1',
      userId: 'admin-1',
      openedAt: new Date(),
    });
    expect(releaseLookup).toBeDefined();
    releaseLookup?.();
    await listener.waitForPending();
  });
});
