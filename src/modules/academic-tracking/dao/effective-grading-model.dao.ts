import type { Transaction } from '../../../common/ports/transaction-runner.js';

export interface ActiveModelAssignment {
  versionId: string;
  programId: string | null;
}

/**
 * Resolves the published grading model version in force for an IES (and
 * optionally one of its programs) during a given academic period.
 */
export abstract class EffectiveGradingModelDao {
  abstract findEffectiveVersionId(
    params: { iesId: string; programId: string; periodId: string },
    tx?: Transaction,
  ): Promise<string | null>;

  abstract findEffectiveAssignmentsForIes(
    params: { iesId: string; periodId: string },
    tx?: Transaction,
  ): Promise<ActiveModelAssignment[]>;
}
