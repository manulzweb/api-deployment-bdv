import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { adminUser } from '../../../../test/support/users.js';
import { BeneficiaryStatus } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import { ScopeService } from '../../auth/index.js';
import { RiskDao } from '../dao/risk.dao.js';
import { RiskEngine } from './risk-engine.service.js';
import { RiskService } from './risk.service.js';

async function setup(status: BeneficiaryStatus) {
  const recalculate = vi.fn().mockResolvedValue([{ id: 'row' }]);
  const moduleRef = await Test.createTestingModule({
    providers: [
      RiskService,
      {
        provide: RiskDao,
        useValue: {
          institutionOf: async () => 'ies',
          periodExists: async () => true,
          statusOf: async () => status,
        },
      },
      {
        provide: ScopeService,
        useValue: { assertStudentAccess: async () => undefined },
      },
      { provide: RiskEngine, useValue: { recalculate } },
      {
        provide: TenantTransactionRunner,
        useValue: {
          run: (_: string, work: (tx: unknown) => unknown) => work({}),
        },
      },
      { provide: AuditLogger, useValue: { record: async () => undefined } },
    ],
  }).compile();
  return { service: moduleRef.get(RiskService), recalculate };
}

describe('RiskService.recalculate', () => {
  it.each([
    BeneficiaryStatus.ACTIVE,
    BeneficiaryStatus.DEFERRED,
    BeneficiaryStatus.SUSPENDED,
  ])('recalculates a %s beneficiary', async (status) => {
    const { service, recalculate } = await setup(status);
    await expect(
      service.recalculate('student', 'period', 'Review', adminUser),
    ).resolves.toHaveLength(1);
    expect(recalculate).toHaveBeenCalledOnce();
  });
  it.each([
    BeneficiaryStatus.BENEFIT_LOST,
    BeneficiaryStatus.WITHDRAWN,
    BeneficiaryStatus.GRADUATED,
    BeneficiaryStatus.CONDONED,
  ])('rejects a %s beneficiary with 409', async (status) => {
    const { service, recalculate } = await setup(status);
    await expect(
      service.recalculate('student', 'period', 'Review', adminUser),
    ).rejects.toThrow(ConflictException);
    expect(recalculate).not.toHaveBeenCalled();
  });
});
