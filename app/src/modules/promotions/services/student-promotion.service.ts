import { ConflictException, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import {
  BeneficiaryStatus,
  PromotionResult,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { PromotionRiskEvaluator } from '../../../common/ports/promotion-risk-evaluator.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { todayColombiaCalendarDate } from '../../../common/utils/local-calendar-date.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import { TrackingRecordsService } from '../../academic-tracking/services/tracking-records.service.js';
import { BeneficiaryPromotionService } from '../../beneficiaries/services/beneficiary-promotion.service.js';
import { PromotionEvaluationDao } from '../dao/promotion-evaluation.dao.js';
import { PromotionExceptionDao } from '../dao/promotion-exception.dao.js';
import { PromotionDao } from '../dao/promotion.dao.js';
import { DuplicatePromotionError } from '../promotions.errors.js';
import {
  PROMOTION_AUDIT_ENTITY,
  type Promotion,
  type PromotionEvaluation,
} from '../promotions.types.js';
import {
  resolvePromotionOutcome,
  type ResolvedPromotionOutcome,
} from '../rules/promotion-evaluator.rules.js';
import {
  assertStillEvaluated,
  isWaitingForException,
  notEvaluatedError,
  outdatedProgramError,
  outdatedSemesterError,
  outdatedStatusError,
  type PromotionRequest,
} from '../rules/promotion-selection.js';
import type { AppliedPromotion } from '../rules/promotion-tally.js';
import type { ResolvedTargetOpenPeriod } from './promotion-context.service.js';

/** What every student of the same IES shares in one execution. */
export interface PromotionBatch {
  iesId: string;
  period: AcademicPeriod;
  targetPeriod: ResolvedTargetOpenPeriod | null;
  user: AuthUser;
}

interface PromotionStep extends PromotionRequest {
  batch: PromotionBatch;
  evaluation: PromotionEvaluation;
  outcome: ResolvedPromotionOutcome;
}

/** Promotes one evaluated student inside the tenant transaction it receives. */
@Injectable()
export class StudentPromotionService {
  constructor(
    private readonly promotionDao: PromotionDao,
    private readonly evaluationDao: PromotionEvaluationDao,
    private readonly exceptionDao: PromotionExceptionDao,
    private readonly beneficiaries: BeneficiaryPromotionService,
    private readonly trackingRecords: TrackingRecordsService,
    private readonly riskEvaluator: PromotionRiskEvaluator,
    private readonly audit: AuditLogger,
  ) {}

  async savedResult(
    beneficiaryId: string,
    { iesId, period }: PromotionBatch,
    tx: Transaction,
  ): Promise<PromotionResult | null> {
    const existing =
      await this.promotionDao.findPromotionByBeneficiaryAndPeriod(
        iesId,
        beneficiaryId,
        period.id,
        tx,
      );
    return existing?.result ?? null;
  }

  /** Null when an exception is pending: the student is left for later. */
  async promote(
    request: PromotionRequest,
    batch: PromotionBatch,
    tx: Transaction,
  ): Promise<AppliedPromotion | null> {
    const step = await this.decide(request, batch, tx);
    if (!step) return null;
    const promotion = await this.register(step, tx);
    await this.applyToBeneficiary(step, tx);
    const nextRecordCreated = await this.openNextRecord(step, tx);
    await this.evaluateRisk(step, promotion, tx);
    await this.recordAudit(step, promotion, tx);
    return {
      promotionId: promotion.id,
      result: step.outcome.result,
      graduated: step.outcome.graduated,
      nextRecordCreated,
    };
  }

  /**
   * Locks the evaluation and the student, and resolves what happens. Whatever
   * the result is, it only holds for the data that was evaluated. The sheet
   * needs no lock: the closed period is held and nobody can change it.
   */
  private async decide(
    request: PromotionRequest,
    batch: PromotionBatch,
    tx: Transaction,
  ): Promise<PromotionStep | null> {
    const { candidate, decision } = request;
    const evaluation =
      await this.evaluationDao.findEvaluationByBeneficiaryAndPeriodForUpdate(
        batch.iesId,
        candidate.beneficiaryId,
        batch.period.id,
        tx,
      );
    if (!evaluation) throw notEvaluatedError(candidate, batch.period.code);
    const placement = await this.beneficiaries.lockPlacement(
      candidate.beneficiaryId,
      tx,
    );
    if (placement.status !== BeneficiaryStatus.ACTIVE) {
      throw outdatedStatusError(candidate, batch.period.code);
    }
    if (placement.currentSemester !== evaluation.currentSemester) {
      throw outdatedSemesterError(candidate, batch.period.code);
    }
    if (
      placement.programId !== candidate.programId ||
      evaluation.programDurationSemesters !== candidate.programDurationSemesters
    ) {
      throw outdatedProgramError(candidate, batch.period.code);
    }
    assertStillEvaluated(
      candidate,
      { evaluation, selfReportSubmitted: request.selfReportSubmitted },
      batch.period.code,
    );
    const exception =
      await this.exceptionDao.findExceptionByBeneficiaryAndPeriod(
        batch.iesId,
        candidate.beneficiaryId,
        batch.period.id,
        tx,
      );
    // Read under the lock of the evaluation, which filing one also takes.
    if (isWaitingForException(request, { exceptionRequest: exception })) {
      return null;
    }
    const outcome = resolvePromotionOutcome({
      evaluation,
      exception,
      explicitDecision: decision?.decision ?? null,
    });
    return { ...request, batch, evaluation, outcome };
  }

  private async register(
    { candidate, notes, batch, evaluation, outcome }: PromotionStep,
    tx: Transaction,
  ): Promise<Promotion> {
    try {
      return await this.promotionDao.createPromotionInIes(
        batch.iesId,
        {
          beneficiaryId: candidate.beneficiaryId,
          periodId: batch.period.id,
          trackingRecordId: evaluation.trackingRecordId,
          previousSemester: outcome.previousSemester,
          newSemester: outcome.newSemester,
          result: outcome.result,
          evaluatedRules: evaluation.evaluatedRules,
          notes,
          registeredById: batch.user.id,
          approvedById: outcome.approvedById,
        },
        tx,
      );
    } catch (error) {
      if (error instanceof DuplicatePromotionError) {
        throw new ConflictException(error.message);
      }
      throw error;
    }
  }

  /** Graduates the student or moves them to the next semester. */
  private async applyToBeneficiary(
    { candidate, notes, batch, outcome }: PromotionStep,
    tx: Transaction,
  ): Promise<void> {
    const change = {
      beneficiaryId: candidate.beneficiaryId,
      reason:
        notes ??
        `Promotion (${outcome.result}) for period ${batch.period.code}.`,
      userId: batch.user.id,
    };
    if (outcome.graduated) {
      await this.beneficiaries.graduate(
        {
          ...change,
          effectiveDate: todayColombiaCalendarDate(),
          role: batch.user.role,
        },
        tx,
      );
    } else if (outcome.newSemester > outcome.previousSemester) {
      await this.beneficiaries.advanceSemester(
        { ...change, newSemester: outcome.newSemester },
        tx,
      );
    }
  }

  /** Opens the tracking record of the next period; true when it is new. */
  private async openNextRecord(
    { candidate, batch, outcome }: PromotionStep,
    tx: Transaction,
  ): Promise<boolean> {
    if (outcome.graduated || !batch.targetPeriod) return false;
    const next = await this.trackingRecords.createForPromotion(
      {
        iesId: batch.iesId,
        beneficiaryId: candidate.beneficiaryId,
        periodId: batch.targetPeriod.periodId,
        programId: candidate.programId,
        semester: outcome.newSemester,
        userId: batch.user.id,
        requireAssignedModel: batch.targetPeriod.explicit,
      },
      tx,
    );
    return next?.created ?? false;
  }

  private evaluateRisk(
    { candidate, batch, evaluation, outcome }: PromotionStep,
    promotion: Promotion,
    tx: Transaction,
  ): Promise<void> {
    return this.riskEvaluator.evaluatePromotionRisk(
      {
        iesId: batch.iesId,
        beneficiaryId: candidate.beneficiaryId,
        periodId: batch.period.id,
        promotionId: promotion.id,
        trackingRecordId: evaluation.trackingRecordId,
        result: outcome.result,
        previousSemester: outcome.previousSemester,
        newSemester: outcome.newSemester,
      },
      tx,
    );
  }

  private async recordAudit(
    { candidate, notes, batch, outcome }: PromotionStep,
    promotion: Promotion,
    tx: Transaction,
  ): Promise<void> {
    await this.audit.record(
      {
        userId: batch.user.id,
        action: AuditAction.PROMOTION,
        entity: PROMOTION_AUDIT_ENTITY,
        entityId: promotion.id,
        iesId: batch.iesId,
        studentId: candidate.beneficiaryId,
        newValue: {
          periodId: promotion.periodId,
          previousSemester: promotion.previousSemester,
          newSemester: promotion.newSemester,
          result: promotion.result,
          ...(promotion.result === PromotionResult.NOT_PROMOTED && {
            improvementPlanId: promotion.id,
            alertId: promotion.id,
          }),
          graduated: outcome.graduated,
          approvedById: promotion.approvedById,
        },
        ...(notes !== null && { reason: notes }),
      },
      tx,
    );
  }
}
