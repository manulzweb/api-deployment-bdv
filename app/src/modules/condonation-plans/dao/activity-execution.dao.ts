import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { ActivityExecution } from '../condonation-plans.types.js';

export type NewActivityExecution = Omit<
  ActivityExecution,
  'id' | 'planId' | 'createdAt'
>;

/** Activities carried out, recorded against a committed plan activity. */
export abstract class ActivityExecutionDao {
  abstract create(
    data: NewActivityExecution,
    tx: Transaction,
  ): Promise<ActivityExecution>;
  abstract findById(
    id: string,
    tx: Transaction,
  ): Promise<ActivityExecution | null>;
  /** Hours executed in every activity of the plan. */
  abstract sumHoursOfPlan(planId: string, tx: Transaction): Promise<number>;
}
