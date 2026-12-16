import { describe, expect, it } from 'vitest';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import { InProcessEventPublisher } from '../../../common/ports/in-process-event-publisher.js';
import { ACADEMIC_PERIOD_OPENED_EVENT } from '../../academic-periods/academic-periods.types.js';
import {
  InMemoryEffectiveGradingModelDao,
  InMemoryTrackingRecordDao,
} from '../../../../test/support/in-memory-tracking.js';
import { TrackingEventsListener } from './tracking-events.listener.js';

describe('TrackingEventsListener', () => {
  it('generates empty tracking records in batch on academic-period.opened without duplicates', async () => {
    const bus = new InProcessEventPublisher();
    const trackingDao = new InMemoryTrackingRecordDao();
    const effectiveModels = new InMemoryEffectiveGradingModelDao();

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
      status: BeneficiaryStatus.DEFERRED,
      fullName: 'Deferred Student',
      documentNumber: '1003',
      programName: 'Engineering',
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

    const listener = new TrackingEventsListener(
      bus,
      trackingDao,
      effectiveModels,
    );
    listener.onModuleInit();

    const event = {
      periodId: 'period-1',
      code: '2027-1',
      userId: 'admin-1',
      openedAt: new Date(),
    };
    await bus.publish(ACADEMIC_PERIOD_OPENED_EVENT, event);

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

    expect(first?.record.versionId).toBe('ver-default');
    expect(second?.record.versionId).toBe('ver-medicine');
    expect(deferred).toBeNull();

    // Publishing again is idempotent (skipDuplicates).
    const duplicateRunCount = await listener.generateForPeriod(event);
    expect(duplicateRunCount).toBe(0);
  });
});
