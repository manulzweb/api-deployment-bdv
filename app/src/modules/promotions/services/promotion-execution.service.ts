import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { splitIntoBatches } from '../../../common/utils/split-into-batches.js';
import { toPage } from '../../../common/utils/to-page.js';
import type { AcademicPeriod } from '../../academic-periods/academic-periods.types.js';
import {
  PromotionEvaluationDao,
  type PromotionCandidateData,
} from '../dao/promotion-evaluation.dao.js';
import { PromotionDao } from '../dao/promotion.dao.js';
import type {
  ExecutePromotionsDto,
  PromotionDecisionEntryDto,
} from '../dto/promotion-input.dto.js';
import type { PromotionQueryDto } from '../dto/promotion-query.dto.js';
import type {
  PromotionBatchExecutionResult,
  PromotionEvaluationItem,
  PromotionItem,
} from '../promotions.types.js';
import {
  alreadyPromotedError,
  selectPromotable,
  type PromotionRequest,
  type PromotionSelection,
} from '../rules/promotion-selection.js';
import {
  tallyPromotions,
  type AppliedPromotion,
} from '../rules/promotion-tally.js';
import { PromotionContextService } from './promotion-context.service.js';
import {
  StudentPromotionService,
  type PromotionBatch,
} from './student-promotion.service.js';

/** Far below the 5 seconds a transaction may take. */
const STUDENTS_PER_TRANSACTION = 25;
const EVALUATIONS_PER_PAGE = 500;

/** The students of one IES, checked and ready to be promoted. */
interface IesPromotionBatch extends PromotionBatch {
  selection: PromotionSelection;
  /** Students whose earlier promotion is an error instead of a skip. */
  requested: ReadonlySet<string>;
}

interface IesPromotionResult {
  applied: AppliedPromotion[];
  alreadyPromoted: number;
  pendingTracking: number;
}

/**
 * Runs individual and bulk promotions (F6 #2-#3). Conflicts are found before
 * writing; then each group of students is saved in its own transaction, and
 * running it again continues with whoever is missing.
 */
@Injectable()
export class PromotionExecutionService {
  constructor(
    private readonly promotionDao: PromotionDao,
    private readonly evaluationDao: PromotionEvaluationDao,
    private readonly context: PromotionContextService,
    private readonly students: StudentPromotionService,
  ) {}

  async execute(
    dto: ExecutePromotionsDto,
    user: AuthUser,
  ): Promise<PromotionBatchExecutionResult> {
    const period = await this.context.findPeriod(dto.periodId);
    const batches = await this.prepareBatches(dto, period, user);

    const results: IesPromotionResult[] = [];
    for (const batch of batches) results.push(await this.runBatch(batch));

    const applied = results.flatMap((result) => result.applied);
    const total = (count: 'alreadyPromoted' | 'pendingTracking') =>
      results.reduce((sum, result) => sum + result[count], 0);
    const iesId = batches.length === 1 ? (batches[0]?.iesId ?? null) : null;
    return {
      periodId: period.id,
      iesId,
      targetPeriodId: dto.targetPeriodId ?? null,
      ...tallyPromotions(applied),
      skippedAlreadyPromotedCount: total('alreadyPromoted'),
      skippedPendingTrackingCount: total('pendingTracking'),
      promotions: await this.findApplied(
        { periodId: period.id, ...(iesId !== null && { iesId }) },
        applied,
        total('alreadyPromoted'),
      ),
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

  /** Reads and checks everything before the first transaction opens. */
  private async prepareBatches(
    dto: ExecutePromotionsDto,
    period: AcademicPeriod,
    user: AuthUser,
  ): Promise<IesPromotionBatch[]> {
    const targetIesIds = await this.context.resolveTargetIesIds(
      user,
      dto.iesId,
    );
    const decisions = indexDecisions(dto.decisions);
    const iesIds = await this.context.resolveClosedIesIds(
      period,
      targetIesIds,
      dto.iesId !== undefined || user.scope.type === 'IES',
    );
    const candidates = await Promise.all(
      iesIds.map((iesId) =>
        this.evaluationDao.findEvaluationCandidatesInIes(
          iesId,
          period.id,
          dto.beneficiaryIds,
        ),
      ),
    );
    assertAllFound(dto.beneficiaryIds, candidates.flat());

    const requested = new Set(decisions.keys());
    const [onlyId, ...others] = dto.beneficiaryIds ?? [];
    if (onlyId !== undefined && others.length === 0) requested.add(onlyId);

    const batches: IesPromotionBatch[] = [];
    for (const [index, iesId] of iesIds.entries()) {
      const requests = (candidates[index] ?? []).map((candidate) =>
        toRequest(candidate, decisions, dto.notes),
      );
      batches.push({
        iesId,
        period,
        user,
        requested,
        targetPeriod: await this.context.resolveTargetOpenPeriod(
          period,
          iesId,
          dto.targetPeriodId,
        ),
        selection: selectPromotable({
          requests,
          requested,
          evaluations: await this.findEvaluations(period.id, iesId),
          period,
        }),
      });
    }
    return batches;
  }

  private async findEvaluations(
    periodId: string,
    iesId: string,
  ): Promise<Map<string, PromotionEvaluationItem>> {
    const found = new Map<string, PromotionEvaluationItem>();
    for (let page = 1, last = 1; page <= last; page += 1) {
      const { data, total } =
        await this.evaluationDao.findEvaluationsConsolidated(
          { periodId, iesId },
          { page, limit: EVALUATIONS_PER_PAGE },
        );
      for (const item of data) found.set(item.evaluation.beneficiaryId, item);
      last = Math.ceil(total / EVALUATIONS_PER_PAGE);
    }
    return found;
  }

  private async runBatch(
    batch: IesPromotionBatch,
  ): Promise<IesPromotionResult> {
    const { ready, alreadyPromoted, pendingTracking } = batch.selection;
    const applied: AppliedPromotion[] = [];
    for (const requests of splitIntoBatches(ready, STUDENTS_PER_TRANSACTION)) {
      applied.push(...(await this.promoteTogether(requests, batch)));
    }
    return {
      applied,
      // Someone else may have promoted a student since the selection.
      alreadyPromoted: alreadyPromoted + ready.length - applied.length,
      pendingTracking,
    };
  }

  private promoteTogether(
    requests: readonly PromotionRequest[],
    batch: IesPromotionBatch,
  ): Promise<AppliedPromotion[]> {
    return this.context.runInIes(batch.iesId, async (tx) => {
      const applied: AppliedPromotion[] = [];
      for (const request of requests) {
        const { candidate } = request;
        const { beneficiaryId } = candidate;
        if (!(await this.students.isPromoted(beneficiaryId, batch, tx))) {
          applied.push(await this.students.promote(request, batch, tx));
        } else if (batch.requested.has(beneficiaryId)) {
          throw alreadyPromotedError(candidate, batch.period.id);
        }
      }
      return applied;
    });
  }

  private async findApplied(
    filter: { periodId: string; iesId?: string },
    applied: readonly AppliedPromotion[],
    skipped: number,
  ): Promise<PromotionItem[]> {
    if (applied.length === 0) return [];
    const { data } = await this.promotionDao.findPromotionsConsolidated(
      filter,
      { page: 1, limit: Math.max(applied.length + skipped, 100) },
    );
    const ids = new Set(applied.map((item) => item.promotionId));
    return data.filter((item) => ids.has(item.promotion.id));
  }
}

function toRequest(
  candidate: PromotionCandidateData,
  decisions: ReadonlyMap<string, PromotionDecisionEntryDto>,
  defaultNotes: string | undefined,
): PromotionRequest {
  const decision = decisions.get(candidate.beneficiaryId) ?? null;
  return {
    candidate,
    decision,
    notes: decision?.notes ?? defaultNotes ?? null,
  };
}

function assertAllFound(
  requestedIds: readonly string[] | undefined,
  candidates: readonly PromotionCandidateData[],
): void {
  const foundIds = new Set(candidates.map((item) => item.beneficiaryId));
  const missingId = requestedIds?.find((id) => !foundIds.has(id));
  if (missingId) {
    throw new NotFoundException(
      `Active beneficiary "${missingId}" does not exist within scope for promotion execution.`,
    );
  }
}

function indexDecisions(
  decisions: readonly PromotionDecisionEntryDto[] = [],
): Map<string, PromotionDecisionEntryDto> {
  const map = new Map<string, PromotionDecisionEntryDto>();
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
