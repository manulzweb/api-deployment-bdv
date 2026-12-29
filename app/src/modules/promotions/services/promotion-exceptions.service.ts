import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { PromotionExceptionStatus } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { toPage } from '../../../common/utils/to-page.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import { PromotionEvaluationDao } from '../dao/promotion-evaluation.dao.js';
import { PromotionExceptionDao } from '../dao/promotion-exception.dao.js';
import { PromotionDao } from '../dao/promotion.dao.js';
import type {
  ApprovePromotionExceptionDto,
  CreatePromotionExceptionDto,
  RejectPromotionExceptionDto,
} from '../dto/promotion-input.dto.js';
import type { PromotionExceptionQueryDto } from '../dto/promotion-query.dto.js';
import { DuplicatePromotionExceptionError } from '../promotions.errors.js';
import {
  PROMOTION_EXCEPTION_AUDIT_ENTITY,
  type PromotionExceptionItem,
} from '../promotions.types.js';
import {
  assertCanRequestException,
  assertCanReviewException,
} from '../rules/promotion-evaluator.rules.js';
import { PromotionContextService } from './promotion-context.service.js';

/** Exception requests and ADMIN-only approval/rejection workflow (F6 #4). */
@Injectable()
export class PromotionExceptionsService {
  constructor(
    private readonly exceptionDao: PromotionExceptionDao,
    private readonly evaluationDao: PromotionEvaluationDao,
    private readonly promotionDao: PromotionDao,
    private readonly context: PromotionContextService,
    private readonly audit: AuditLogger,
  ) {}

  async request(
    dto: CreatePromotionExceptionDto,
    user: AuthUser,
  ): Promise<PromotionExceptionItem> {
    const item = await this.context.getAccessibleEvaluation(
      dto.evaluationId,
      user,
    );
    const iesId = item.evaluation.iesId;

    const exceptionId = await this.context.runInIes(iesId, async (tx) => {
      const evaluation = await this.evaluationDao.findEvaluationForUpdate(
        iesId,
        dto.evaluationId,
        tx,
      );
      if (!evaluation) {
        throw new NotFoundException(
          `Promotion evaluation "${dto.evaluationId}" does not exist.`,
        );
      }

      const [existingPromotion, existingException] = await Promise.all([
        this.promotionDao.findPromotionByBeneficiaryAndPeriod(
          iesId,
          evaluation.beneficiaryId,
          evaluation.periodId,
          tx,
        ),
        this.exceptionDao.findExceptionByBeneficiaryAndPeriod(
          iesId,
          evaluation.beneficiaryId,
          evaluation.periodId,
          tx,
        ),
      ]);

      assertCanRequestException({
        evaluation,
        alreadyPromoted: Boolean(existingPromotion),
        existingException,
      });

      try {
        const created = await this.exceptionDao.createExceptionInIes(
          iesId,
          {
            evaluationId: evaluation.id,
            beneficiaryId: evaluation.beneficiaryId,
            periodId: evaluation.periodId,
            reason: dto.reason,
            requestedById: user.id,
            requestedAt: new Date(),
          },
          tx,
        );
        await this.audit.record(
          {
            userId: user.id,
            action: AuditAction.CREATE,
            entity: PROMOTION_EXCEPTION_AUDIT_ENTITY,
            entityId: created.id,
            iesId,
            studentId: created.beneficiaryId,
            newValue: {
              evaluationId: created.evaluationId,
              periodId: created.periodId,
              status: created.status,
              reason: created.reason,
            },
            reason: dto.reason,
          },
          tx,
        );
        return created.id;
      } catch (error) {
        if (error instanceof DuplicatePromotionExceptionError) {
          throw new ConflictException(error.message);
        }
        throw error;
      }
    });

    return this.context.getAccessibleException(exceptionId, user);
  }

  async findAll(
    { page, limit, ...filters }: PromotionExceptionQueryDto,
    user: AuthUser,
  ): Promise<Page<PromotionExceptionItem>> {
    const scoped = this.context.restrictStaffFilterToScope(filters, user);
    if (!scoped) {
      return toPage([], 0, { page, limit });
    }
    const { data, total } = await this.exceptionDao.findExceptionsConsolidated(
      scoped,
      { page, limit },
    );
    return toPage(data, total, { page, limit });
  }

  findOne(id: string, user: AuthUser): Promise<PromotionExceptionItem> {
    return this.context.getAccessibleException(id, user);
  }

  approve(
    id: string,
    dto: ApprovePromotionExceptionDto,
    user: AuthUser,
  ): Promise<PromotionExceptionItem> {
    return this.review(
      id,
      PromotionExceptionStatus.APPROVED,
      dto.comment ?? null,
      user,
    );
  }

  reject(
    id: string,
    dto: RejectPromotionExceptionDto,
    user: AuthUser,
  ): Promise<PromotionExceptionItem> {
    return this.review(id, PromotionExceptionStatus.REJECTED, dto.reason, user);
  }

  private async review(
    id: string,
    targetStatus:
      PromotionExceptionStatus.APPROVED | PromotionExceptionStatus.REJECTED,
    reviewComment: string | null,
    user: AuthUser,
  ): Promise<PromotionExceptionItem> {
    const item = await this.context.getAccessibleException(id, user);
    const iesId = item.exception.iesId;

    await this.context.runInIes(iesId, async (tx) => {
      // The evaluation first, as the promotion does: whoever is being promoted
      // now is seen as promoted here.
      await this.evaluationDao.findEvaluationForUpdate(
        iesId,
        item.exception.evaluationId,
        tx,
      );
      const locked = await this.exceptionDao.findExceptionForUpdate(
        iesId,
        id,
        tx,
      );
      if (!locked) {
        throw new NotFoundException(
          `Promotion exception "${id}" does not exist.`,
        );
      }

      const existingPromotion =
        await this.promotionDao.findPromotionByBeneficiaryAndPeriod(
          iesId,
          locked.beneficiaryId,
          locked.periodId,
          tx,
        );
      assertCanReviewException({
        exception: locked,
        alreadyPromoted: Boolean(existingPromotion),
        targetStatus,
        reviewComment,
      });

      const updated = await this.exceptionDao.reviewExceptionInIes(
        iesId,
        id,
        {
          status: targetStatus,
          reviewedById: user.id,
          reviewedAt: new Date(),
          reviewComment,
        },
        tx,
      );
      await this.audit.record(
        {
          userId: user.id,
          action: AuditAction.STATUS_CHANGE,
          entity: PROMOTION_EXCEPTION_AUDIT_ENTITY,
          entityId: updated.id,
          iesId,
          studentId: updated.beneficiaryId,
          oldValue: { status: locked.status },
          newValue: {
            status: updated.status,
            reviewComment: updated.reviewComment,
          },
          ...(reviewComment !== null && { reason: reviewComment }),
        },
        tx,
      );
    });

    return this.context.getAccessibleException(id, user);
  }
}
