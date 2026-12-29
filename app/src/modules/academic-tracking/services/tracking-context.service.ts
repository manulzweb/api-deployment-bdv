import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { PeriodStatus } from '../../../common/enums/index.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { conflictOnDatabaseRule } from '../../../database/database-rule-conflict.js';
import { AcademicPeriodsService } from '../../academic-periods/services/academic-periods.service.js';
import { PeriodIesService } from '../../academic-periods/services/period-ies.service.js';
import { ScopeService } from '../../auth/index.js';
import {
  TrackingRecordDao,
  type BeneficiaryTarget,
  type TrackingRecordBundle,
} from '../dao/tracking-record.dao.js';
import {
  assertEditableRecordStatus,
  assertWritablePeriod,
} from '../rules/tracking-validation.rules.js';

/** Opens a tracking record to a user: scope, period guards and row lock. */
@Injectable()
export class TrackingContextService {
  constructor(
    private readonly trackingDao: TrackingRecordDao,
    private readonly periods: AcademicPeriodsService,
    private readonly periodIes: PeriodIesService,
    private readonly scope: ScopeService,
    private readonly transactions: TenantTransactionRunner,
  ) {}

  runInIes<T>(
    iesId: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    return conflictOnDatabaseRule(this.transactions.run(iesId, work));
  }

  /**
   * Runs a write of the sheets of a period that cannot close until it ends
   * (409 if it already did). The period is locked before any sheet.
   */
  writeInPeriod<T>(
    target: { iesId: string; periodId: string },
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    return this.runInIes(target.iesId, async (tx) => {
      assertWritablePeriod(await this.trackingDao.holdOpenPeriod(target, tx));
      return work(tx);
    });
  }

  async getAccessibleBeneficiary(
    beneficiaryId: string,
    user: AuthUser,
  ): Promise<BeneficiaryTarget> {
    const beneficiary =
      await this.trackingDao.findBeneficiaryTarget(beneficiaryId);
    if (!beneficiary) {
      throw new NotFoundException(
        `Beneficiary "${beneficiaryId}" does not exist.`,
      );
    }
    await this.scope.assertStudentAccess(user, beneficiary);
    return beneficiary;
  }

  async getAccessibleBundle(
    id: string,
    user: AuthUser,
  ): Promise<TrackingRecordBundle> {
    const bundle = await this.trackingDao.findById(id);
    if (!bundle) {
      throw new NotFoundException(`Tracking record "${id}" does not exist.`);
    }
    await this.scope.assertStudentAccess(user, {
      id: bundle.record.beneficiaryId,
      iesId: bundle.record.iesId,
    });
    return bundle;
  }

  async lockBundle(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<TrackingRecordBundle> {
    const bundle = await this.trackingDao.findByIdInIesForUpdate(iesId, id, tx);
    if (!bundle) {
      throw new NotFoundException(`Tracking record "${id}" does not exist.`);
    }
    return bundle;
  }

  async lockEditableBundle(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<TrackingRecordBundle> {
    const bundle = await this.lockBundle(iesId, id, tx);
    assertEditableRecordStatus(bundle.record.status);
    return bundle;
  }

  async assertWritableForIes(periodId: string, iesId: string): Promise<void> {
    assertWritablePeriod(
      await this.periodIes.canWriteGrades({ periodId, iesId }),
    );
  }

  async assertPeriodNotGloballyClosed(periodId: string): Promise<void> {
    const period = await this.periods.findOne(periodId);
    if (period.status === PeriodStatus.CLOSED) {
      throw new ConflictException(
        `Academic period "${period.code}" is CLOSED and cannot change tracking records.`,
      );
    }
  }

  findPeriod(periodId: string) {
    return this.periods.findOne(periodId);
  }
}
