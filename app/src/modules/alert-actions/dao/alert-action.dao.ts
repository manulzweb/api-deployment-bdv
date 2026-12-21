import type { PageRows } from '../../../common/dto/page.js';
import type { FollowUpStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  AlertAction,
  AlertActionChanges,
  AlertActionDetail,
  AlertRef,
} from '../alert-actions.types.js';

export interface PageRequest {
  page: number;
  limit: number;
}

export interface BoardFilter extends PageRequest {
  iesId?: string;
  status: FollowUpStatus;
  /** Keeps the actions due before this calendar date (`YYYY-MM-DD`). */
  dueBefore?: string;
}

export type NewAlertAction = Pick<
  AlertAction,
  'alertId' | 'description' | 'assigneeId' | 'dueDate' | 'createdById'
>;

export abstract class AlertActionDao {
  abstract findAlert(alertId: string): Promise<AlertRef | null>;
  abstract findByAlert(
    alert: AlertRef,
    page: PageRequest,
  ): Promise<PageRows<AlertAction>>;
  abstract findById(
    alert: AlertRef,
    actionId: string,
  ): Promise<AlertAction | null>;
  /** Actions of every IES in the filter, the closest due date first. */
  abstract board(filter: BoardFilter): Promise<PageRows<AlertActionDetail>>;
  /** True when the user is an active administrator or operator of the IES. */
  abstract canBeAssigned(userId: string, iesId: string): Promise<boolean>;
  abstract create(data: NewAlertAction, tx: Transaction): Promise<AlertAction>;
  abstract update(
    actionId: string,
    changes: AlertActionChanges,
    tx: Transaction,
  ): Promise<AlertAction>;
}
