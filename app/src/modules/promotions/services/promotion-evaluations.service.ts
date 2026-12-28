import { Injectable, ConflictException } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { PromotionClassification } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { toPage } from '../../../common/utils/to-page.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import { PromotionEvaluationDao } from '../dao/promotion-evaluation.dao.js';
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
import { assertCanManuallyAdjust } from '../rules/promotion-evaluator.rules.js';
import { PromotionContextService } from './promotion-context.service.js';
import { PromotionEvaluationRunner } from './promotion-evaluation-runner.service.js';

/** Starts, lists and manually adjusts the evaluations before a promotion (F6 #1). */
@Injectable()
export class PromotionEvaluationsService {
  constructor(
    private readonly evaluationDao: PromotionEvaluationDao,
    private readonly promotionDao: PromotionDao,
    private readonly context: PromotionContextService,
    private readonly runner: PromotionEvaluationRunner,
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

    return this.runner.run({
      period,
      iesIds: closedIesIds,
      userId: user.id,
      beneficiaryIds: dto.beneficiaryIds,
    });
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
      : (await this.evaluationDao.findAllIesWithSchemas()).map(
          (item) => item.id,
        );
    return this.runner.run({ period, iesIds, userId });
  }

  async findAll(
    { page, limit, ...filters }: PromotionEvaluationQueryDto,
    user: AuthUser,
  ): Promise<Page<PromotionEvaluationItem>> {
    const scoped = this.context.restrictStaffFilterToScope(filters, user);
    if (!scoped) {
      return toPage([], 0, { page, limit });
    }
    const { data, total } =
      await this.evaluationDao.findEvaluationsConsolidated(scoped, {
        page,
        limit,
      });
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
      const locked = await this.evaluationDao.findEvaluationForUpdate(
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
      const updated = await this.evaluationDao.updateEvaluationAdjustment(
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
}
