import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  adminUser,
  operatorOf,
  studentOf,
} from '../../../../test/support/users.js';
import { InMemoryPeriodIesConfigDao } from '../../../../test/support/in-memory-ies-periods.js';
import type { ScopeService } from '../../auth/index.js';
import type { AcademicPeriodsService } from './academic-periods.service.js';
import { PeriodIesQueryService } from './period-ies-query.service.js';

const PAGE = { page: 1, limit: 20 };
const PERIOD = 'period-1';

describe('PeriodIesQueryService', () => {
  let configs: InMemoryPeriodIesConfigDao;
  let periods: { findOne: ReturnType<typeof vi.fn> };
  let scope: { assertIesAccess: ReturnType<typeof vi.fn> };
  let service: PeriodIesQueryService;

  beforeEach(async () => {
    configs = new InMemoryPeriodIesConfigDao();
    periods = { findOne: vi.fn().mockResolvedValue({ id: PERIOD }) };
    scope = { assertIesAccess: vi.fn().mockResolvedValue(undefined) };
    service = new PeriodIesQueryService(
      periods as unknown as AcademicPeriodsService,
      configs,
      scope as unknown as ScopeService,
    );
    await configs.upsert(
      { periodId: PERIOD, iesId: 'ies-a' },
      { closureRequestedAt: new Date('2027-06-01') },
    );
    await configs.upsert(
      { periodId: PERIOD, iesId: 'ies-b' },
      { extensionReason: 'Late grades' },
    );
  });

  it('lists every IES for an administrator and only the pending ones on request', async () => {
    await expect(
      service.findByPeriod(PERIOD, PAGE, adminUser),
    ).resolves.toMatchObject({ meta: { total: 2 } });
    await expect(
      service.findByPeriod(
        PERIOD,
        { ...PAGE, pendingClosure: true },
        adminUser,
      ),
    ).resolves.toMatchObject({
      data: [{ iesId: 'ies-a' }],
      meta: { total: 1 },
    });
  });

  it('limits an operator to its IES and gives a student an empty page', async () => {
    await expect(
      service.findByPeriod(PERIOD, PAGE, operatorOf('ies-b')),
    ).resolves.toMatchObject({
      data: [{ iesId: 'ies-b' }],
      meta: { total: 1 },
    });
    await expect(
      service.findByPeriod(PERIOD, PAGE, studentOf('ies-a')),
    ).resolves.toMatchObject({ data: [], meta: { total: 0 } });
  });

  it('answers 404 for a missing period or an IES without settings', async () => {
    periods.findOne.mockRejectedValueOnce(new NotFoundException());
    await expect(
      service.findByPeriod('missing', PAGE, adminUser),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.findOne({ periodId: PERIOD, iesId: 'ies-c' }, adminUser),
    ).rejects.toThrow(NotFoundException);
  });

  it('checks the scope before returning the settings of an IES', async () => {
    scope.assertIesAccess.mockRejectedValueOnce(new NotFoundException());

    await expect(
      service.findOne(
        { periodId: PERIOD, iesId: 'ies-a' },
        operatorOf('other'),
      ),
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.findOne({ periodId: PERIOD, iesId: 'ies-a' }, adminUser),
    ).resolves.toMatchObject({ iesId: 'ies-a' });
  });
});
