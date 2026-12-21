import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { PromotionResult } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { PromotionRiskEvaluator } from '../../../common/ports/promotion-risk-evaluator.js';
import { todayColombiaCalendarDate } from '../../../common/utils/local-calendar-date.js';
import { toPage } from '../../../common/utils/to-page.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import { TrackingRecordsService } from '../../academic-tracking/services/tracking-records.service.js';
import { BeneficiariesService } from '../../beneficiaries/beneficiaries.service.js';
import { DuplicatePromotionError, PromotionDao } from '../dao/promotion.dao.js';
import type {
  ExecutePromotionsDto,
  PromotionDecisionEntryDto,
} from '../dto/promotion-input.dto.js';
import type { PromotionQueryDto } from '../dto/promotion-query.dto.js';
import {
  PROMOTION_AUDIT_ENTITY,
  type PromotionBatchExecutionResult,
  type PromotionItem,
} from '../promotions.types.js';
import { resolvePromotionOutcome } from '../rules/promotion-evaluator.rules.js';
import {
  PromotionContextService,
  type ResolvedTargetOpenPeriod,
} from './promotion-context.service.js';

/** Executes individual and bulk semester promotions, graduations, and next-period records (F6 #2-#3). */
@Injectable()
export class PromotionExecutionService {
  constructor(
    private readonly promotionDao: PromotionDao,
    private readonly context: PromotionContextService,
    private readonly beneficiaries: BeneficiariesService,
    private readonly trackingRecords: TrackingRecordsService,
    private readonly riskEvaluator: PromotionRiskEvaluator,
    private readonly audit: AuditLogger,
  ) {}

  async execute(
    dto: ExecutePromotionsDto,
    user: AuthUser,
  ): Promise<PromotionBatchExecutionResult> {
    const period = await this.context.findPeriod(dto.periodId);
    const targetIesIds = await this.context.resolveTargetIesIds(
      user,
      dto.iesId,
    );
    const decisionsByBeneficiary = indexDecisions(dto.decisions);

    const closedIesIds = await this.context.resolveClosedIesIds(
      period,
      targetIesIds,
      dto.iesId !== undefined || user.scope.type === 'IES',
    );

    const candidatesByIes = new Map(
      await Promise.all(
        closedIesIds.map(
          async (iesId) =>
            [
              iesId,
              await this.promotionDao.findEvaluationCandidatesInIes(
                iesId,
                period.id,
                dto.beneficiaryIds,
              ),
            ] as const,
        ),
      ),
    );
    if (dto.beneficiaryIds && dto.beneficiaryIds.length > 0) {
      const foundIds = new Set(
        [...candidatesByIes.values()].flat().map((item) => item.beneficiaryId),
      );
      const missingId = dto.beneficiaryIds.find((id) => !foundIds.has(id));
      if (missingId) {
        throw new NotFoundException(
          `Active beneficiary "${missingId}" does not exist within scope for promotion execution.`,
        );
      }
    }

    const targetPeriodByIes = new Map<
      string,
      ResolvedTargetOpenPeriod | null
    >();
    for (const iesId of closedIesIds) {
      targetPeriodByIes.set(
        iesId,
        await this.context.resolveTargetOpenPeriod(
          period,
          iesId,
          dto.targetPeriodId,
        ),
      );
    }

    const createdIds: string[] = [];
    let promotedCount = 0;
    let notPromotedCount = 0;
    let exceptionApprovedCount = 0;
    let graduatedCount = 0;
    let nextTrackingRecordsCreatedCount = 0;
    let skippedAlreadyPromotedCount = 0;

    const singleExplicitTarget = dto.beneficiaryIds?.length === 1;

    for (const iesId of closedIesIds) {
      const candidates = candidatesByIes.get(iesId) ?? [];
      if (candidates.length === 0) continue;

      const targetPeriod = targetPeriodByIes.get(iesId) ?? null;

      await this.context.runInIes(iesId, async (tx) => {
        for (const candidate of candidates) {
          const existingPromotion =
            await this.promotionDao.findPromotionByBeneficiaryAndPeriod(
              iesId,
              candidate.beneficiaryId,
              period.id,
              tx,
            );
          if (existingPromotion) {
            if (
              singleExplicitTarget ||
              decisionsByBeneficiary.has(candidate.beneficiaryId)
            ) {
              throw new ConflictException(
                new DuplicatePromotionError(candidate.beneficiaryId, period.id)
                  .message,
              );
            }
            skippedAlreadyPromotedCount += 1;
            continue;
          }

          const evaluation =
            await this.promotionDao.findEvaluationByBeneficiaryAndPeriodForUpdate(
              iesId,
              candidate.beneficiaryId,
              period.id,
              tx,
            );
          if (!evaluation) {
            throw new ConflictException(
              `Beneficiary "${candidate.beneficiaryName}" has not been evaluated for period "${period.code}" yet.`,
            );
          }

          const exception =
            await this.promotionDao.findExceptionByBeneficiaryAndPeriod(
              iesId,
              candidate.beneficiaryId,
              period.id,
              tx,
            );
          const decisionEntry = decisionsByBeneficiary.get(
            candidate.beneficiaryId,
          );
          const outcome = resolvePromotionOutcome({
            evaluation,
            exception,
            explicitDecision: decisionEntry?.decision ?? null,
          });

          const promotionNotes = decisionEntry?.notes ?? dto.notes ?? null;
          let promotion;
          try {
            promotion = await this.promotionDao.createPromotionInIes(
              iesId,
              {
                beneficiaryId: candidate.beneficiaryId,
                periodId: period.id,
                trackingRecordId: evaluation.trackingRecordId,
                previousSemester: outcome.previousSemester,
                newSemester: outcome.newSemester,
                result: outcome.result,
                evaluatedRules: evaluation.evaluatedRules,
                notes: promotionNotes,
                registeredById: user.id,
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

          const lifecycleReason =
            promotionNotes ??
            `Promotion (${outcome.result}) for period ${period.code}.`;

          if (outcome.graduated) {
            await this.beneficiaries.graduateForPromotion(
              {
                beneficiaryId: candidate.beneficiaryId,
                reason: lifecycleReason,
                effectiveDate: todayColombiaCalendarDate(),
                role: user.role,
                userId: user.id,
              },
              tx,
            );
            graduatedCount += 1;
          } else if (outcome.newSemester > outcome.previousSemester) {
            await this.beneficiaries.advanceSemesterForPromotion(
              {
                beneficiaryId: candidate.beneficiaryId,
                newSemester: outcome.newSemester,
                reason: lifecycleReason,
                userId: user.id,
              },
              tx,
            );
          }

          if (!outcome.graduated && targetPeriod) {
            const nextTracking = await this.trackingRecords.createForPromotion(
              {
                iesId,
                beneficiaryId: candidate.beneficiaryId,
                periodId: targetPeriod.periodId,
                programId: candidate.programId,
                semester: outcome.newSemester,
                userId: user.id,
                requireAssignedModel: targetPeriod.explicit,
              },
              tx,
            );
            if (nextTracking?.created) {
              nextTrackingRecordsCreatedCount += 1;
            }
          }

          await this.riskEvaluator.evaluatePromotionRisk(
            {
              iesId,
              beneficiaryId: candidate.beneficiaryId,
              periodId: period.id,
              promotionId: promotion.id,
              trackingRecordId: evaluation.trackingRecordId,
              result: outcome.result,
              previousSemester: outcome.previousSemester,
              newSemester: outcome.newSemester,
            },
            tx,
          );

          await this.audit.record(
            {
              userId: user.id,
              action: AuditAction.PROMOTION,
              entity: PROMOTION_AUDIT_ENTITY,
              entityId: promotion.id,
              iesId,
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
              ...(promotionNotes !== null && { reason: promotionNotes }),
            },
            tx,
          );

          createdIds.push(promotion.id);
          if (outcome.result === PromotionResult.PROMOTED) {
            promotedCount += 1;
          } else if (outcome.result === PromotionResult.EXCEPTION_APPROVED) {
            exceptionApprovedCount += 1;
          } else {
            notPromotedCount += 1;
          }
        }
      });
    }

    const singleIesId = closedIesIds.length === 1 ? closedIesIds[0] : null;
    const promotions: PromotionItem[] = [];
    if (createdIds.length > 0) {
      const { data } = await this.promotionDao.findPromotionsConsolidated(
        {
          periodId: period.id,
          ...(singleIesId !== null && { iesId: singleIesId }),
        },
        {
          page: 1,
          limit: Math.max(createdIds.length + skippedAlreadyPromotedCount, 100),
        },
      );
      const createdSet = new Set(createdIds);
      promotions.push(
        ...data.filter((item) => createdSet.has(item.promotion.id)),
      );
    }

    return {
      periodId: period.id,
      iesId: singleIesId ?? null,
      targetPeriodId: dto.targetPeriodId ?? null,
      executedCount: createdIds.length,
      promotedCount,
      notPromotedCount,
      exceptionApprovedCount,
      graduatedCount,
      nextTrackingRecordsCreatedCount,
      skippedAlreadyPromotedCount,
      promotions,
    };
  }

  async findAll(
    { page, limit, ...filters }: PromotionQueryDto,
    user: AuthUser,
  ): Promise<Page<PromotionItem>> {
    const scoped = this.context.restrictPromotionFilterToScope(filters, user);
    if (!scoped) {
      return toPage([], 0, { page, limit });
    }
    const { data, total } = await this.promotionDao.findPromotionsConsolidated(
      scoped,
      { page, limit },
    );
    return toPage(data, total, { page, limit });
  }

  findOne(id: string, user: AuthUser): Promise<PromotionItem> {
    return this.context.getAccessiblePromotion(id, user);
  }
}

function indexDecisions(
  decisions?: PromotionDecisionEntryDto[],
): Map<string, PromotionDecisionEntryDto> {
  const map = new Map<string, PromotionDecisionEntryDto>();
  if (!decisions) return map;
  for (const entry of decisions) {
    if (map.has(entry.beneficiaryId)) {
      throw new ConflictException(
        `Duplicate decision entry for beneficiary "${entry.beneficiaryId}".`,
      );
    }
    map.set(entry.beneficiaryId, entry);
  }
  return map;
}
