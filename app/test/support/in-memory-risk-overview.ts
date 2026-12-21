import { FollowUpStatus } from '../../src/common/enums/index.js';
import { RiskOverviewDao } from '../../src/modules/risk/dao/risk-overview.dao.js';
import type {
  AlertHistoryQuery,
  AlertsQuery,
  StudentRiskQuery,
} from '../../src/modules/risk/dto/risk-overview.dto.js';
import type {
  AlertHistoryEntry,
  AlertSummary,
  StudentRisk,
} from '../../src/modules/risk/risk-overview.types.js';

const pageOf = <T>(
  rows: T[],
  { page, limit }: AlertHistoryQuery | AlertsQuery | StudentRiskQuery,
) => ({
  data: rows.slice((page - 1) * limit, page * limit),
  total: rows.length,
});

export class InMemoryRiskOverviewDao extends RiskOverviewDao {
  readonly storedAlerts: AlertSummary[] = [];
  readonly storedStudents: StudentRisk[] = [];

  async alerts(query: AlertsQuery) {
    return pageOf(
      this.storedAlerts.filter(
        (row) =>
          row.status === query.status &&
          (!query.iesId || row.iesId === query.iesId),
      ),
      query,
    );
  }

  async alert(id: string) {
    const found = this.storedAlerts.find((row) => row.id === id);
    return found ? { ...found } : null;
  }

  async closeAlert(id: string, reason: string, closedAt: Date) {
    const found = this.storedAlerts.find(
      (row) => row.id === id && row.status === FollowUpStatus.OPEN,
    );
    if (!found) return false;
    Object.assign(found, {
      status: FollowUpStatus.CLOSED,
      closedAt,
      closingReason: reason,
    });
    return true;
  }

  readonly storedHistory: (AlertHistoryEntry & { alertId: string })[] = [];

  async history({ id }: { id: string }, query: AlertHistoryQuery) {
    const rows = this.storedHistory.filter((row) => row.alertId === id);
    return pageOf(
      rows.map((row) => ({
        id: row.id,
        riskAssessmentId: row.riskAssessmentId,
        level: row.level,
        reason: row.reason,
        createdAt: row.createdAt,
      })),
      query,
    );
  }

  async students(query: StudentRiskQuery) {
    return pageOf(
      this.storedStudents.filter(
        (row) =>
          (!query.iesId || row.iesId === query.iesId) &&
          (!query.level || row.level === query.level),
      ),
      query,
    );
  }
}
