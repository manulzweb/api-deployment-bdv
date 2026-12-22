import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/auth-user.js';
import { FollowUpStatus } from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import { toPage } from '../../../common/utils/to-page.js';
import { ScopeService } from '../../auth/index.js';
import { RiskOverviewDao } from '../dao/risk-overview.dao.js';
import type {
  AlertHistoryQuery,
  AlertsQuery,
  StudentRiskQuery,
} from '../dto/risk-overview.dto.js';

@Injectable()
export class RiskOverviewService {
  constructor(
    private readonly dao: RiskOverviewDao,
    private readonly scope: ScopeService,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  async alerts(query: AlertsQuery, user: AuthUser) {
    const { data, total } = await this.dao.alerts(this.scoped(query, user));
    return toPage(data, total, query);
  }

  async students(query: StudentRiskQuery, user: AuthUser) {
    const { data, total } = await this.dao.students(this.scoped(query, user));
    return toPage(data, total, query);
  }

  /** 404 for an alert of another institution. */
  async history(id: string, query: AlertHistoryQuery, user: AuthUser) {
    const alert = await this.dao.alert(id);
    if (!alert) throw new NotFoundException('Alert not found.');
    await this.scope.assertIesAccess(user, alert.iesId);
    const { data, total } = await this.dao.history(alert, query);
    return toPage(data, total, query);
  }

  /** Documents the action taken and closes the alert (F11 step 6). */
  async close(id: string, reason: string, user: AuthUser) {
    const alert = await this.dao.alert(id);
    if (!alert) throw new NotFoundException('Alert not found.');
    await this.scope.assertIesAccess(user, alert.iesId);
    const closedAt = new Date();
    await this.transactions.run(alert.iesId, async (tx) => {
      if (!(await this.dao.closeAlert(id, reason, closedAt, tx)))
        throw new ConflictException('The alert is already closed.');
      await this.audit.record(
        {
          userId: user.id,
          iesId: alert.iesId,
          studentId: alert.beneficiaryId,
          action: 'STATUS_CHANGE',
          entity: 'alerts',
          entityId: id,
          oldValue: { status: FollowUpStatus.OPEN },
          newValue: { status: FollowUpStatus.CLOSED },
          reason,
        },
        tx,
      );
    });
    return {
      ...alert,
      status: FollowUpStatus.CLOSED,
      closedAt,
      closingReason: reason,
    };
  }

  /** An IES user is limited to its institution; asking for another is 404. */
  private scoped<Query extends { iesId?: string }>(
    query: Query,
    user: AuthUser,
  ): Query {
    const { iesId } = this.scope.filterFor(user);
    if (!iesId) return query;
    if (query.iesId && query.iesId !== iesId) throw new NotFoundException();
    return { ...query, iesId };
  }
}
