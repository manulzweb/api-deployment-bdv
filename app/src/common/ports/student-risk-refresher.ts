import type { Transaction } from './transaction-runner.js';

/**
 * Port for recalculating the risk of a student right after one of its
 * sources changes, in the transaction that changed it.
 */
export abstract class StudentRiskRefresher {
  abstract refresh(
    student: { iesId: string; beneficiaryId: string; periodId: string },
    tx: Transaction,
  ): Promise<void>;
}
