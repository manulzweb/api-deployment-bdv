import { describe, expect, it, vi } from 'vitest';
import { AlertType } from '../../common/enums/index.js';
import type { AcademicPeriod } from '../academic-periods/academic-periods.types.js';
import { AlertDetectionService } from './alert-detection.service.js';
import type { AlertSweepDao, PeriodException } from './dao/alert-sweep.dao.js';

const period = {
  id: 'period',
  gradeDeadline: new Date('2027-06-15T00:00:00Z'),
  selfReportWindows: [],
} as unknown as AcademicPeriod;

async function check(now: string, exception: PeriodException | null = null) {
  const dao = {
    periodException: vi.fn().mockResolvedValue(exception),
    missingCutoffs: vi.fn().mockResolvedValue(['student']),
    missingSelfReports: vi.fn().mockResolvedValue([]),
    reconcile: vi.fn().mockResolvedValue(undefined),
  };
  const service = new AlertDetectionService(dao as unknown as AlertSweepDao);
  await service.check('ies', period, new Date(now));
  const cutoffs = dao.reconcile.mock.calls.find(
    (call) => call[1] === AlertType.CUTOFF_MISSING,
  );
  return { dao, causes: cutoffs?.[2] as unknown[] | undefined };
}

describe('AlertDetectionService', () => {
  it('raises missing cutoffs only after the deadline', async () => {
    expect((await check('2027-06-14T00:00:00Z')).causes).toEqual([]);
    expect((await check('2027-06-16T00:00:00Z')).causes).toHaveLength(1);
  });

  it('waits for the extended deadline of the IES', async () => {
    const extended = {
      closed: false,
      extendedDeadline: new Date('2027-06-30T00:00:00Z'),
    };

    expect((await check('2027-06-16T00:00:00Z', extended)).causes).toEqual([]);
    expect((await check('2027-07-01T00:00:00Z', extended)).causes).toHaveLength(
      1,
    );
  });

  it('leaves the alerts of a closed IES as they are', async () => {
    const { dao } = await check('2027-07-01T00:00:00Z', {
      closed: true,
      extendedDeadline: null,
    });

    expect(dao.reconcile).not.toHaveBeenCalled();
  });
});
