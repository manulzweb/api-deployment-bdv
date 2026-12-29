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
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import { AcademicPeriodsService } from '../../academic-periods/services/academic-periods.service.js';
import { PeriodIesService } from '../../academic-periods/services/period-ies.service.js';
import { ScopeService } from '../../auth/index.js';
import {
  PromotionEvaluationDao,
  type PromotionEvaluationFilter,
} from '../dao/promotion-evaluation.dao.js';
import {
  PromotionExceptionDao,
  type PromotionExceptionFilter,
} from '../dao/promotion-exception.dao.js';
import { PromotionDao, type PromotionFilter } from '../dao/promotion.dao.js';
import type {
  PromotionEvaluationItem,
  PromotionExceptionItem,
  PromotionItem,
} from '../promotions.types.js';
import { assertPeriodClosedForPromotion } from '../rules/promotion-evaluator.rules.js';

export interface ResolvedTargetOpenPeriod {
  periodId: string;
  explicit: boolean;
}

/** Shared scope checks, period closure guards, and tenant transaction runner for promotions. */
@Injectable()
export class PromotionContextService {
  constructor(
    private readonly evaluationDao: PromotionEvaluationDao,
    private readonly exceptionDao: PromotionExceptionDao,
    private readonly promotionDao: PromotionDao,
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

  restrictStaffFilterToScope<
    T extends
      PromotionEvaluationFilter | PromotionExceptionFilter | { iesId?: string },
  >(filters: T, user: AuthUser): T | null {
    const { iesId, studentId } = this.scope.filterFor(user);
    if (studentId !== undefined) return null;
    if (iesId === undefined) return filters;
    if (filters.iesId !== undefined && filters.iesId !== iesId) {
      return null;
    }
    return { ...filters, iesId };
  }

  restrictPromotionFilterToScope(
    filters: PromotionFilter,
    user: AuthUser,
  ): PromotionFilter | null {
    const { iesId, studentId } = this.scope.filterFor(user);
    if (studentId !== undefined) {
      if (
        filters.beneficiaryId !== undefined &&
        filters.beneficiaryId !== studentId
      ) {
        return null;
      }
      if (user.scope.type !== 'STUDENT' || !user.scope.iesId) return null;
      if (filters.iesId && filters.iesId !== user.scope.iesId) return null;
      return { ...filters, iesId: user.scope.iesId, beneficiaryId: studentId };
    }
    if (iesId !== undefined) {
      if (filters.iesId !== undefined && filters.iesId !== iesId) {
        return null;
      }
      return { ...filters, iesId };
    }
    return filters;
  }

  async resolveTargetIesIds(
    user: AuthUser,
    requestedIesId?: string,
  ): Promise<string[]> {
    const allTargets = await this.evaluationDao.findAllIesWithSchemas();
    if (user.scope.type === 'STUDENT') {
      throw new NotFoundException();
    }
    if (user.scope.type === 'IES') {
      const scopedIesId = user.scope.iesId;
      if (requestedIesId !== undefined && requestedIesId !== scopedIesId) {
        throw new NotFoundException();
      }
      const match = allTargets.find((item) => item.id === scopedIesId);
      if (!match) {
        throw new NotFoundException(
          `IES "${scopedIesId}" does not have a ready tenant schema.`,
        );
      }
      return [match.id];
    }

    if (requestedIesId !== undefined) {
      const match = allTargets.find((item) => item.id === requestedIesId);
      if (!match) {
        throw new NotFoundException(
          `IES "${requestedIesId}" does not exist or has no tenant schema.`,
        );
      }
      return [match.id];
    }

    return allTargets.map((item) => item.id);
  }

  async getAccessibleEvaluation(
    id: string,
    user: AuthUser,
  ): Promise<PromotionEvaluationItem> {
    if (user.scope.type === 'STUDENT') {
      throw new NotFoundException();
    }
    const item = await this.evaluationDao.findEvaluationById(id);
    if (!item) {
      throw new NotFoundException(
        `Promotion evaluation "${id}" does not exist.`,
      );
    }
    await this.scope.assertIesAccess(user, item.evaluation.iesId);
    return item;
  }

  async getAccessibleException(
    id: string,
    user: AuthUser,
  ): Promise<PromotionExceptionItem> {
    if (user.scope.type === 'STUDENT') {
      throw new NotFoundException();
    }
    const item = await this.exceptionDao.findExceptionById(id);
    if (!item) {
      throw new NotFoundException(
        `Promotion exception "${id}" does not exist.`,
      );
    }
    await this.scope.assertIesAccess(user, item.exception.iesId);
    return item;
  }

  async getAccessiblePromotion(
    id: string,
    user: AuthUser,
  ): Promise<PromotionItem> {
    const item = await this.promotionDao.findPromotionById(id);
    if (!item) {
      throw new NotFoundException(`Promotion "${id}" does not exist.`);
    }
    await this.scope.assertStudentAccess(user, {
      id: item.promotion.beneficiaryId,
      iesId: item.promotion.iesId,
    });
    return item;
  }

  findPeriod(periodId: string): Promise<AcademicPeriod> {
    return this.periods.findOne(periodId);
  }

  async isIesClosedForPeriod(
    period: AcademicPeriod,
    iesId: string,
  ): Promise<boolean> {
    if (period.status === PeriodStatus.CLOSED) return true;
    return this.periodIes.isClosedForIes({ periodId: period.id, iesId });
  }

  async assertIesClosedForPeriod(
    period: AcademicPeriod,
    iesId: string,
  ): Promise<void> {
    const iesClosed = await this.periodIes.isClosedForIes({
      periodId: period.id,
      iesId,
    });
    assertPeriodClosedForPromotion({
      periodCode: period.code,
      periodStatus: period.status,
      iesClosed,
    });
  }

  async resolveClosedIesIds(
    period: AcademicPeriod,
    targetIesIds: string[],
    explicitSingleIes: boolean,
  ): Promise<string[]> {
    if (explicitSingleIes) {
      const singleIesId = targetIesIds[0];
      if (!singleIesId) {
        throw new ConflictException(
          'No eligible IES tenant schema found for promotion operation.',
        );
      }
      await this.assertIesClosedForPeriod(period, singleIesId);
      return [singleIesId];
    }

    const closedIesIds: string[] = [];
    for (const iesId of targetIesIds) {
      if (await this.isIesClosedForPeriod(period, iesId)) {
        closedIesIds.push(iesId);
      }
    }
    if (closedIesIds.length === 0) {
      assertPeriodClosedForPromotion({
        periodCode: period.code,
        periodStatus: PeriodStatus.OPEN,
        iesClosed: false,
      });
    }
    return closedIesIds;
  }

  async resolveTargetOpenPeriod(
    evaluatedPeriod: AcademicPeriod,
    iesId: string,
    explicitTargetPeriodId?: string,
  ): Promise<ResolvedTargetOpenPeriod | null> {
    if (explicitTargetPeriodId !== undefined) {
      if (explicitTargetPeriodId === evaluatedPeriod.id) {
        throw new ConflictException(
          'Target period for next tracking records must differ from the evaluated closed period.',
        );
      }
      const target = await this.periods.findOne(explicitTargetPeriodId);
      if (target.status !== PeriodStatus.OPEN) {
        throw new ConflictException(
          `Target period "${target.code}" must be OPEN to generate next tracking records.`,
        );
      }
      const canWrite = await this.periodIes.canWriteGrades({
        periodId: target.id,
        iesId,
      });
      if (!canWrite) {
        throw new ConflictException(
          `Target period "${target.code}" is closed for IES "${iesId}".`,
        );
      }
      return { periodId: target.id, explicit: true };
    }

    const openPeriods = await this.periods.findAll({
      page: 1,
      limit: 20,
      status: PeriodStatus.OPEN,
    });
    const candidates = openPeriods.data
      .filter(
        (candidate) =>
          candidate.id !== evaluatedPeriod.id &&
          candidate.startDate.getTime() >= evaluatedPeriod.startDate.getTime(),
      )
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime());

    for (const candidate of candidates) {
      const writable = await this.periodIes.canWriteGrades({
        periodId: candidate.id,
        iesId,
      });
      if (writable) {
        return { periodId: candidate.id, explicit: false };
      }
    }
    return null;
  }
}
