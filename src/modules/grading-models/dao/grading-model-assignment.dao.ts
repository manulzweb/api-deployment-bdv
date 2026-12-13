import type { BaseEntity } from '../../../common/entities/base.entity.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { GradingModelAssignment } from '../grading-models.types.js';

export type NewAssignment = Omit<GradingModelAssignment, keyof BaseEntity>;

/** Versions in force for each IES and program (`ies_grading_models`). */
export abstract class GradingModelAssignmentDao {
  abstract create(
    data: NewAssignment,
    tx?: Transaction,
  ): Promise<GradingModelAssignment>;
  /** Assignments of an IES, newest first. */
  abstract findByIes(
    iesId: string,
    tx?: Transaction,
  ): Promise<GradingModelAssignment[]>;
  /** Assignments of an IES for one program, or for every program (`null`). */
  abstract findByTarget(
    target: { iesId: string; programId: string | null },
    tx?: Transaction,
  ): Promise<GradingModelAssignment[]>;
  abstract existsForIes(iesId: string, tx?: Transaction): Promise<boolean>;
  abstract setEndPeriod(
    id: string,
    toPeriodId: string,
    tx?: Transaction,
  ): Promise<GradingModelAssignment>;
}
