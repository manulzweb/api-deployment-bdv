import type { Transaction } from '../../../common/ports/transaction-runner.js';

export interface GenerationTarget {
  iesId: string;
  periodId: string;
}

export interface StudentWithoutRecord {
  id: string;
  programId: string;
  currentSemester: number;
}

/** What is missing to have one sheet per ACTIVE student in the open periods. */
export abstract class TrackingGenerationDao {
  /**
   * Open periods of each IES that still take grades. A reopened period is left
   * out: it exists to correct what it had, and a new sheet for a student who
   * joined later would stop it from closing again.
   */
  abstract findTargets(now: Date): Promise<GenerationTarget[]>;

  /**
   * Holds the period (`FOR SHARE`) until `tx` ends, so it does not close
   * meanwhile. `false` if it is no longer open for the IES.
   */
  abstract holdOpenPeriod(
    target: GenerationTarget,
    tx: Transaction,
  ): Promise<boolean>;

  /**
   * ACTIVE students without a sheet in the period, ordered by id. They are held
   * until `tx` ends; the ones another transaction is changing are left out.
   */
  abstract findStudentsWithoutRecord(
    target: GenerationTarget,
    page: { afterId?: string; take: number },
    tx: Transaction,
  ): Promise<StudentWithoutRecord[]>;
}
