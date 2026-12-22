import { Injectable, ConflictException } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { PromotionClassification } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { toPage } from '../../../common/utils/to-page.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import type { PromotionRule } from '../../grading-models/grading-models.types.js';
import { GradingModelsService } from '../../grading-models/services/grading-models.service.js';
import { SelfReportCompletionService } from '../../self-reports/services/self-report-completion.service.js';
import { PromotionDao } from '../dao/promotion.dao.js';
import type {
  AdjustPromotionEvaluationDto,
  EvaluatePromotionsDto,
} from '../dto/promotion-input.dto.js';
import type { PromotionEvaluationQueryDto } from '../dto/promotion-query.dto.js';
import {
  PROMOTION_EVALUATION_AUDIT_ENTITY,
  type PromotionEvaluationItem,
  type PromotionEvaluationRunResult,
} from '../promotions.types.js';
import {
  assertCanManuallyAdjust,
  evaluatePromotionRules,
} from '../rules/promotion-evaluator.rules.js';
import { PromotionContextService } from './promotion-context.service.js';

/** Pre-execution promotion rule evaluation and manual classification overrides (F6 #1). */
@Injectable()
export class PromotionEvaluationsService {
  constructor(
    private readonly promotionDao: PromotionDao,
    private readonly context: PromotionContextService,
    private readonly gradingModels: GradingModelsService,
    private readonly selfReports: SelfReportCompletionService,
    private readonly audit: AuditLogger,
  ) {}

  /** Evaluates active beneficiaries in a closed period/IES and stores pre-execution proposals. */
  async evaluate(
    dto: EvaluatePromotionsDto,
    user: AuthUser,
  ): Promise<PromotionEvaluationRunResult> {
    const period = await this.context.findPeriod(dto.periodId);
    const targetIesIds = await this.context.resolveTargetIesIds(
      user,
      dto.iesId,
    );

    const closedIesIds = await this.context.resolveClosedIesIds(
      period,
      targetIesIds,
      dto.iesId !== undefined || user.scope.type === 'IES',
    );

    return this.runEvaluationForIesList(
      period,
      closedIesIds,
      user.id,
      dto.beneficiaryIds,
    );
  }

  /** Background entry point triggered when a period or IES closes. */
  async evaluateClosedPeriodForBackground(
    periodId: string,
    userId: string,
    specificIesId?: string,
  ): Promise<PromotionEvaluationRunResult> {
    const period = await this.context.findPeriod(periodId);
    const iesIds = specificIesId
      ? [specificIesId]
      : (await this.promotionDao.findAllIesWithSchemas()).map(
          (item) => item.id,
        );
    return this.runEvaluationForIesList(period, iesIds, userId);
  }

  async findAll(
    { page, limit, ...filters }: PromotionEvaluationQueryDto,
    user: AuthUser,
  ): Promise<Page<PromotionEvaluationItem>> {
    const scoped = this.context.restrictStaffFilterToScope(filters, user);
    if (!scoped) {
      return toPage([], 0, { page, limit });
    }
    const { data, total } = await this.promotionDao.findEvaluationsConsolidated(
      scoped,
      { page, limit },
    );
    return toPage(data, total, { page, limit });
  }

  findOne(id: string, user: AuthUser): Promise<PromotionEvaluationItem> {
    return this.context.getAccessibleEvaluation(id, user);
  }

  /** Overrides `effectiveClassification` before execution, requiring an explicit audit reason. */
  async adjustManually(
    id: string,
    dto: AdjustPromotionEvaluationDto,
    user: AuthUser,
  ): Promise<PromotionEvaluationItem> {
    const current = await this.context.getAccessibleEvaluation(id, user);
    const iesId = current.evaluation.iesId;

    await this.context.runInIes(iesId, async (tx) => {
      const locked = await this.promotionDao.findEvaluationForUpdate(
        iesId,
        id,
        tx,
      );
      if (!locked) {
        return;
      }
      const existingPromotion =
        await this.promotionDao.findPromotionByBeneficiaryAndPeriod(
          iesId,
          locked.beneficiaryId,
          locked.periodId,
          tx,
        );
      assertCanManuallyAdjust({
        alreadyPromoted: Boolean(existingPromotion),
        reason: dto.reason,
      });

      if (
        locked.computedClassification ===
          PromotionClassification.NOT_ELIGIBLE &&
        dto.classification !== PromotionClassification.NOT_ELIGIBLE
      ) {
        throw new ConflictException(
          'An ineligible student requires an approved promotion exception.',
        );
      }
      const updated = await this.promotionDao.updateEvaluationAdjustment(
        iesId,
        id,
        {
          effectiveClassification: dto.classification,
          manualAdjustmentReason: dto.reason,
          adjustedById: user.id,
          adjustedAt: new Date(),
        },
        tx,
      );
      await this.audit.record(
        {
          userId: user.id,
          action: AuditAction.UPDATE,
          entity: PROMOTION_EVALUATION_AUDIT_ENTITY,
          entityId: updated.id,
          iesId,
          studentId: updated.beneficiaryId,
          oldValue: {
            effectiveClassification: locked.effectiveClassification,
            manualAdjustmentReason: locked.manualAdjustmentReason,
          },
          newValue: {
            effectiveClassification: updated.effectiveClassification,
            manualAdjustmentReason: updated.manualAdjustmentReason,
          },
          reason: dto.reason,
        },
        tx,
      );
    });

    return this.context.getAccessibleEvaluation(id, user);
  }

  private async runEvaluationForIesList(
    period: AcademicPeriod,
    iesIds: string[],
    userId: string,
    beneficiaryIds?: string[],
  ): Promise<PromotionEvaluationRunResult> {
    const globalRules = await this.gradingModels.findGlobalPromotionRules();
    const versionRulesCache = new Map<string, PromotionRule[]>();

    let evaluatedCount = 0;
    let skippedExecutedCount = 0;
    const touchedIds: string[] = [];

    for (const iesId of iesIds) {
      const candidates = await this.promotionDao.findEvaluationCandidatesInIes(
        iesId,
        period.id,
        beneficiaryIds,
      );
      if (candidates.length === 0) continue;

      const submittedSelfReports =
        await this.selfReports.findSubmittedBeneficiaryIdsForPeriod(
          iesId,
          period.id,
        );
      const missingVersionIds = [
        ...new Set(
          candidates
            .map((candidate) => candidate.tracking?.versionId)
            .filter(
              (versionId): versionId is string =>
                typeof versionId === 'string' &&
                !versionRulesCache.has(versionId),
            ),
        ),
      ];
      await Promise.all(
        missingVersionIds.map(async (versionId) => {
          const { version } = await this.gradingModels.findVersion(versionId);
          versionRulesCache.set(versionId, version.promotionRules);
        }),
      );

      await this.context.runInIes(iesId, async (tx) => {
        for (const candidate of candidates) {
          if (candidate.hasPromotion) {
            skippedExecutedCount += 1;
            continue;
          }

          const modelRules = candidate.tracking
            ? (versionRulesCache.get(candidate.tracking.versionId) ?? [])
            : [];
          const decision = evaluatePromotionRules({
            metrics: {
              trackingStatus: candidate.tracking?.status ?? null,
              finalGrade: candidate.tracking?.finalGrade ?? null,
              normalizedGrade: candidate.tracking?.normalizedGrade ?? null,
              academicStatus: candidate.tracking?.academicStatus ?? null,
              failedSubjects: candidate.tracking?.failedSubjects ?? null,
              attendancePct: candidate.tracking?.attendancePct ?? null,
              englishPassed: candidate.tracking?.englishPassed ?? null,
              selfReportSubmitted: submittedSelfReports.has(
                candidate.beneficiaryId,
              ),
            },
            modelRules,
            globalRules,
          });

          const previous =
            await this.promotionDao.findEvaluationByBeneficiaryAndPeriodForUpdate(
              iesId,
              candidate.beneficiaryId,
              period.id,
              tx,
            );
          const saved = await this.promotionDao.upsertEvaluationInIes(
            iesId,
            {
              beneficiaryId: candidate.beneficiaryId,
              periodId: period.id,
              trackingRecordId: candidate.tracking?.id ?? null,
              currentSemester: candidate.currentSemester,
              programDurationSemesters: candidate.programDurationSemesters,
              computedClassification: decision.computedClassification,
              evaluatedRules: decision.evaluatedRules,
            },
            tx,
          );
          await this.audit.record(
            {
              userId,
              action: previous ? AuditAction.UPDATE : AuditAction.CREATE,
              entity: PROMOTION_EVALUATION_AUDIT_ENTITY,
              entityId: saved.id,
              iesId,
              studentId: saved.beneficiaryId,
              ...(previous && {
                oldValue: {
                  computedClassification: previous.computedClassification,
                  effectiveClassification: previous.effectiveClassification,
                },
              }),
              newValue: {
                computedClassification: saved.computedClassification,
                effectiveClassification: saved.effectiveClassification,
                periodId: saved.periodId,
              },
            },
            tx,
          );
          evaluatedCount += 1;
          touchedIds.push(saved.id);
        }
      });
    }

    const singleIesId = iesIds.length === 1 ? iesIds[0] : null;
    const { data: items } = await this.promotionDao.findEvaluationsConsolidated(
      {
        periodId: period.id,
        ...(singleIesId !== null && { iesId: singleIesId }),
      },
      {
        page: 1,
        limit: Math.max(touchedIds.length + skippedExecutedCount, 100),
      },
    );

    const touchedSet = new Set(touchedIds);
    const filteredItems =
      beneficiaryIds && beneficiaryIds.length > 0
        ? items.filter((item) => touchedSet.has(item.evaluation.id))
        : items;

    let eligibleCount = 0;
    let notEligibleCount = 0;
    let requiresDecisionCount = 0;
    for (const item of filteredItems) {
      if (
        item.evaluation.effectiveClassification ===
        PromotionClassification.ELIGIBLE
      ) {
        eligibleCount += 1;
      } else if (
        item.evaluation.effectiveClassification ===
        PromotionClassification.NOT_ELIGIBLE
      ) {
        notEligibleCount += 1;
      } else {
        requiresDecisionCount += 1;
      }
    }

    return {
      periodId: period.id,
      iesId: singleIesId ?? null,
      evaluatedCount,
      skippedExecutedCount,
      eligibleCount,
      notEligibleCount,
      requiresDecisionCount,
      evaluations: filteredItems,
    };
  }
}
