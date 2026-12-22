import type { PageRows } from '../../../common/dto/page.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  AlertHistoryQuery,
  AlertsQuery,
  StudentRiskQuery,
} from '../dto/risk-overview.dto.js';
import type {
  AlertHistoryEntry,
  AlertSummary,
  StudentRisk,
} from '../risk-overview.types.js';

/** Reads across institutions for the follow-up board (functional design F11). */
export abstract class RiskOverviewDao {
  /** Oldest first, so the longest waiting cases lead. */
  abstract alerts(query: AlertsQuery): Promise<PageRows<AlertSummary>>;
  abstract alert(id: string): Promise<AlertSummary | null>;
  /** False when the alert is no longer open. */
  abstract closeAlert(
    id: string,
    reason: string,
    closedAt: Date,
    tx: Transaction,
  ): Promise<boolean>;
  /** Changes of one alert, oldest first. */
  abstract history(
    alert: Pick<AlertSummary, 'id' | 'iesId'>,
    query: AlertHistoryQuery,
  ): Promise<PageRows<AlertHistoryEntry>>;
  /** Active students, highest risk first; unassessed ones are `NO_DATA`. */
  abstract students(query: StudentRiskQuery): Promise<PageRows<StudentRisk>>;
}
