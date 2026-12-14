import { describe, expect, it } from 'vitest';
import { PeriodStatus } from '../../../common/enums/index.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { toPeriod } from './prisma-academic-period.dao.js';

describe('toPeriod', () => {
  it('validates persisted window JSON and restores dates', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const row = {
      id: 'period-1',
      code: '2026-1',
      startDate: now,
      endDate: now,
      gradeDeadline: now,
      gradeCutoffWindows: [
        {
          name: 'First',
          cutoffOrder: 1,
          startDate: now.toISOString(),
          endDate: now.toISOString(),
        },
      ],
      selfReportWindows: [],
      status: 'SCHEDULED',
      createdAt: now,
      updatedAt: now,
    } satisfies Prisma.AcademicPeriodGetPayload<object>;

    const result = toPeriod(row);
    expect(result.status).toBe(PeriodStatus.SCHEDULED);
    expect(result.gradeCutoffWindows[0]?.startDate).toEqual(now);
  });

  it('rejects malformed persisted window JSON', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const row = {
      id: 'period-1',
      code: '2026-1',
      startDate: now,
      endDate: now,
      gradeDeadline: now,
      gradeCutoffWindows: [{ startDate: 2, endDate: 'bad' }],
      selfReportWindows: [],
      status: 'SCHEDULED',
      createdAt: now,
      updatedAt: now,
    } as unknown as Prisma.AcademicPeriodGetPayload<object>;

    expect(() => toPeriod(row)).toThrow();
  });
});
