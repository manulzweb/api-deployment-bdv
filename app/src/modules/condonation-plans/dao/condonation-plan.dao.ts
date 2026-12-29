import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type {
  CondonationPlanStatus,
  TrafficLight,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  CondonationPlan,
  CondonationPlanDetail,
  PlanContent,
} from '../condonation-plans.types.js';
import type { PlanQueryDto } from '../dto/plan-query.dto.js';

/**
 * A transaction opened in the schema of one IES. Tenant rows carry no
 * `ies_id`, so the DAO takes it from here to build the entities.
 */
export interface IesTransaction {
  iesId: string;
  tx: Transaction;
}

/** A new plan in DRAFT. */
export type NewCondonationPlan = PlanContent & {
  beneficiaryId: string;
  createdById: string;
};

/** Filters of the list, already restricted to the user's scope. */
export type PlanFilter = Omit<PlanQueryDto, 'page' | 'limit' | 'status'> & {
  /** Any of these statuses; every status when absent. */
  statuses?: CondonationPlanStatus[];
};

/**
 * New content of a plan. Its activities are replaced only when
 * `replaceActivities` is true, so their ids stay stable otherwise.
 */
export interface PlanContentChange {
  content: PlanContent;
  replaceActivities: boolean;
}

/** A status change and the columns that change with it. */
export interface PlanStatusChange {
  from: CondonationPlanStatus;
  to: CondonationPlanStatus;
  reviewNotes?: string | null;
  version?: number;
  rejectionCount?: number;
  trafficLight?: TrafficLight | null;
  approvedById?: string;
  approvedAt?: Date;
}

/**
 * Thrown by {@link CondonationPlanDao.changeStatus} when the stored status is
 * no longer `change.from`: another request changed it after it was read.
 */
export class StalePlanStatusError extends Error {
  constructor() {
    super('The condonation plan status changed after it was read.');
    this.name = StalePlanStatusError.name;
  }
}

/**
 * Data access for condonation plans. Each plan lives in the schema of its
 * IES; reads across IES go through the consolidated view.
 */
export abstract class CondonationPlanDao {
  /** IES whose schema holds the plan; null when no IES has it. */
  abstract findIesIdOfPlan(planId: string): Promise<string | null>;
  /** IES of the beneficiary, from the global index; null when unknown. */
  abstract findIesIdOfBeneficiary(
    beneficiaryId: string,
  ): Promise<string | null>;
  /** One page of every IES, newest first, then by id for a stable order. */
  abstract findAll(
    filter: PlanFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<CondonationPlan>>;
  abstract findById(
    id: string,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail | null>;
  /**
   * Serializes the plan writes of one beneficiary until the transaction
   * ends, so two requests cannot both pass the overlap check.
   */
  abstract lockBeneficiary(
    beneficiaryId: string,
    at: IesTransaction,
  ): Promise<void>;
  abstract isCondoned(
    beneficiaryId: string,
    at: IesTransaction,
  ): Promise<boolean>;
  /** Every plan of the beneficiary, whatever its status. */
  abstract findByBeneficiary(
    beneficiaryId: string,
    at: IesTransaction,
  ): Promise<CondonationPlan[]>;
  abstract create(
    data: NewCondonationPlan,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail>;
  /** Replaces the general data and, when asked, the list of activities. */
  abstract updateContent(
    id: string,
    change: PlanContentChange,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail>;
  /**
   * Saves the change only if the stored status still equals `change.from`;
   * otherwise writes nothing and throws {@link StalePlanStatusError}.
   */
  abstract changeStatus(
    id: string,
    change: PlanStatusChange,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail>;
}
