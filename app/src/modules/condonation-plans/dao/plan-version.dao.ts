import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { CondonationPlanStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { PlanContent, PlanVersion } from '../condonation-plans.types.js';

export type NewPlanVersion = Pick<
  PlanVersion,
  'planId' | 'version' | 'submittedById'
> & { content: PlanContent };

/** Outcome of the review, written once on the version that was reviewed. */
export interface PlanVersionOutcome {
  status: CondonationPlanStatus;
  comment: string | null;
}

/**
 * Snapshots of a plan sent to review. The content of a version never changes;
 * only its review outcome is written, once.
 */
export abstract class PlanVersionDao {
  abstract create(data: NewPlanVersion, tx: Transaction): Promise<PlanVersion>;
  /** Writes the outcome only while the version is still IN_REVIEW. */
  abstract recordOutcome(
    planId: string,
    version: number,
    outcome: PlanVersionOutcome,
    tx: Transaction,
  ): Promise<void>;
  /** The last version sent to review of each plan that has one. */
  abstract findLatest(
    planIds: readonly string[],
    tx: Transaction,
  ): Promise<PlanVersion[]>;
  /** Versions of the plan, newest first. */
  abstract findByPlan(
    planId: string,
    pagination: PaginationQueryDto,
    tx: Transaction,
  ): Promise<PageRows<PlanVersion>>;
}
