import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { BaseEntity } from '../../../common/entities/base.entity.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { GradingModelAssignment } from '../grading-models.types.js';

export type NewAssignment = Omit<GradingModelAssignment, keyof BaseEntity>;

/** An IES, alone (`programId: null`) or one of its programs. */
export interface AssignmentTarget {
  iesId: string;
  programId: string | null;
}

/** Versions in force for each IES and program (`ies_grading_models`). */
export abstract class GradingModelAssignmentDao {
  abstract realignOpenRecords(
    assignment: GradingModelAssignment,
    from: Date,
    tx: Transaction,
  ): Promise<{ id: string; previousVersion: string; graded: boolean }[]>;
  abstract create(
    data: NewAssignment,
    tx?: Transaction,
  ): Promise<GradingModelAssignment>;
  abstract findById(
    id: string,
    tx?: Transaction,
  ): Promise<GradingModelAssignment | null>;
  /** One page of the assignments of an IES, newest first. */
  abstract findByIes(
    iesId: string,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<GradingModelAssignment>>;
  /** Every assignment of an IES for one program, or for every program (`null`). */
  abstract findByTarget(
    target: AssignmentTarget,
    tx?: Transaction,
  ): Promise<GradingModelAssignment[]>;
  abstract existsForIes(iesId: string, tx?: Transaction): Promise<boolean>;
  abstract setEndPeriod(
    id: string,
    toPeriodId: string,
    tx?: Transaction,
  ): Promise<GradingModelAssignment>;
}
