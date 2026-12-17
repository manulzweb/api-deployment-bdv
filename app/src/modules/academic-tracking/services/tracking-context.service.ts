import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import { RiskEvaluator } from '../../../common/ports/risk-evaluator.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { conflictOnDatabaseRule } from '../../../database/database-rule-conflict.js';
import { AcademicPeriodsService } from '../../academic-periods/services/academic-periods.service.js';
import { PeriodIesService } from '../../academic-periods/services/period-ies.service.js';
import { ScopeService } from '../../auth/index.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import { GradingModelsService } from '../../grading-models/services/grading-models.service.js';
import {
  TRACKING_RECORD_STATUS_CHANGED_EVENT,
  TRACKING_RECORD_UPDATED_EVENT,
  type CutoffGrade,
  type TrackingRecord,
  type TrackingRecordDetail,
  type TrackingRecordStatusChangedEvent,
  type TrackingRecordUpdatedEvent,
} from '../academic-tracking.types.js';
import { EffectiveGradingModelDao } from '../dao/effective-grading-model.dao.js';
import {
  TrackingRecordDao,
  type BeneficiaryTarget,
  type TrackingRecordBundle,
} from '../dao/tracking-record.dao.js';
import {
  assertEditableRecordStatus,
  assertWritablePeriod,
} from '../rules/tracking-validation.rules.js';
import { ConflictException } from '@nestjs/common';
import {
  PeriodStatus,
  type TrackingRecordStatus,
} from '../../../common/enums/index.js';

/** Shared tenant locking, scope, model lookup and domain-event helpers. */
@Injectable()
export class TrackingContextService {
  constructor(
    private readonly trackingDao: TrackingRecordDao,
    private readonly effectiveModels: EffectiveGradingModelDao,
    private readonly gradingModels: GradingModelsService,
    private readonly periods: AcademicPeriodsService,
    private readonly periodIes: PeriodIesService,
    private readonly riskEvaluator: RiskEvaluator,
    private readonly scope: ScopeService,
    private readonly transactions: TenantTransactionRunner,
    private readonly events: EventPublisher,
  ) {}

  runInIes<T>(
    iesId: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    return conflictOnDatabaseRule(this.transactions.run(iesId, work));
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

  async resolveVersionId(
    iesId: string,
    programId: string,
    periodId: string,
  ): Promise<string> {
    const versionId = await this.effectiveModels.findEffectiveVersionId({
      iesId,
      programId,
      periodId,
    });
    if (!versionId) {
      throw new ConflictException(
        `No published grading model is assigned to IES "${iesId}" and program "${programId}" for period "${periodId}".`,
      );
    }
    return versionId;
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

  findVersion(versionId: string) {
    return this.gradingModels.findVersion(versionId);
  }

  async enrichDetail(
    bundle: TrackingRecordBundle,
  ): Promise<TrackingRecordDetail> {
    const { model, version } = await this.gradingModels.findVersion(
      bundle.record.versionId,
    );
    return this.buildDetail(bundle, model, version);
  }

  buildDetail(
    bundle: TrackingRecordBundle,
    model: GradingModel,
    version: GradingModelVersion,
  ): TrackingRecordDetail {
    return {
      record: bundle.record,
      model,
      version,
      cutoffGrades: sortCutoffsByVersion(bundle.cutoffGrades, version),
      englishRecord: bundle.englishRecord,
    };
  }

  async evaluateRisk(
    record: TrackingRecord,
    englishPassed: boolean | null,
    tx: Transaction,
  ): Promise<void> {
    await this.riskEvaluator.evaluateAcademicRisk(
      {
        iesId: record.iesId,
        trackingRecordId: record.id,
        beneficiaryId: record.beneficiaryId,
        periodId: record.periodId,
        estimatedGrade: record.estimatedGrade,
        finalGrade: record.finalGrade,
        normalizedGrade: record.normalizedGrade,
        academicStatus: record.academicStatus,
        attendancePct: record.attendancePct,
        failedSubjects: record.failedSubjects,
        englishPassed,
        versionId: record.versionId,
      },
      tx,
    );
  }

  async publishUpdatedEvent(
    record: TrackingRecord,
    userId: string,
  ): Promise<void> {
    const payload: TrackingRecordUpdatedEvent = {
      trackingRecordId: record.id,
      iesId: record.iesId,
      beneficiaryId: record.beneficiaryId,
      periodId: record.periodId,
      estimatedGrade: record.estimatedGrade,
      finalGrade: record.finalGrade,
      normalizedGrade: record.normalizedGrade,
      academicStatus: record.academicStatus,
      userId,
    };
    await this.events.publish(TRACKING_RECORD_UPDATED_EVENT, payload);
  }

  async publishStatusChangedEvent(
    record: TrackingRecord,
    previousStatus: TrackingRecordStatus,
    reason: string | null,
    userId: string,
  ): Promise<void> {
    const payload: TrackingRecordStatusChangedEvent = {
      trackingRecordId: record.id,
      iesId: record.iesId,
      beneficiaryId: record.beneficiaryId,
      periodId: record.periodId,
      previousStatus,
      newStatus: record.status,
      reason,
      userId,
    };
    await this.events.publish(TRACKING_RECORD_STATUS_CHANGED_EVENT, payload);
  }
}

/** Orders cutoff entries by their configured model component position. */
export function sortCutoffsByVersion(
  cutoffs: readonly CutoffGrade[],
  version: GradingModelVersion,
): CutoffGrade[] {
  const positions = new Map(
    version.components.map((component) => [component.id, component.position]),
  );
  return [...cutoffs].sort(
    (a, b) =>
      (positions.get(a.componentId) ?? 0) - (positions.get(b.componentId) ?? 0),
  );
}
