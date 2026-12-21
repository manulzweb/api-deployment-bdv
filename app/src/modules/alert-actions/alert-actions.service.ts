import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/auth-user.js';
import { FollowUpStatus } from '../../common/enums/index.js';
import { AuditLogger } from '../../common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../common/ports/tenant-transaction-runner.js';
import { todayColombiaCalendarDate } from '../../common/utils/local-calendar-date.js';
import { toPage } from '../../common/utils/to-page.js';
import { ScopeService } from '../auth/index.js';
import type {
  AlertAction,
  AlertActionChanges,
  AlertActionDetail,
  AlertRef,
} from './alert-actions.types.js';
import { AlertActionDao } from './dao/alert-action.dao.js';
import type {
  AlertActionBoardQuery,
  AlertActionsQuery,
  CreateAlertActionDto,
  UpdateAlertActionDto,
} from './dto/alert-action.dto.js';

const AUDIT_ENTITY = 'alert_actions';

/** Follow-up actions of the alerts (F11 step 6). */
@Injectable()
export class AlertActionsService {
  constructor(
    private readonly dao: AlertActionDao,
    private readonly scope: ScopeService,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  async findByAlert(alertId: string, query: AlertActionsQuery, user: AuthUser) {
    const alert = await this.alertInScope(alertId, user);
    const { data, total } = await this.dao.findByAlert(alert, query);
    return toPage(
      data.map((action) => ({ ...action, alert })),
      total,
      query,
    );
  }

  /** The follow-up board; an IES user only sees its institution. */
  async board(query: AlertActionBoardQuery, user: AuthUser) {
    const scoped = this.scope.filterFor(user).iesId;
    if (scoped && query.iesId && query.iesId !== scoped) {
      throw new NotFoundException();
    }
    const { overdue, ...filter } = query;
    const { data, total } = await this.dao.board({
      ...filter,
      iesId: scoped ?? query.iesId,
      dueBefore: overdue === 'true' ? todayColombiaCalendarDate() : undefined,
    });
    return toPage(data, total, query);
  }

  async create(
    alertId: string,
    dto: CreateAlertActionDto,
    user: AuthUser,
  ): Promise<AlertActionDetail> {
    const alert = await this.alertInScope(alertId, user);
    if (alert.status !== FollowUpStatus.OPEN) {
      throw new ConflictException('The alert is already closed.');
    }
    await this.assertAssignable(dto.assigneeId, alert);
    return this.transactions.run(alert.iesId, async (tx) => {
      const action = await this.dao.create(
        {
          alertId,
          description: dto.description,
          assigneeId: dto.assigneeId ?? null,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          createdById: user.id,
        },
        tx,
      );
      await this.audit.record(
        {
          ...auditTarget(alert, action, user),
          action: 'CREATE',
          newValue: audited(action),
        },
        tx,
      );
      return { ...action, alert };
    });
  }

  async update(
    { alertId, actionId }: { alertId: string; actionId: string },
    dto: UpdateAlertActionDto,
    user: AuthUser,
  ): Promise<AlertActionDetail> {
    const alert = await this.alertInScope(alertId, user);
    const current = await this.dao.findById(alert, actionId);
    if (!current) throw new NotFoundException('Alert action not found.');
    await this.assertAssignable(dto.assigneeId, alert);
    return this.transactions.run(alert.iesId, async (tx) => {
      const action = await this.dao.update(
        actionId,
        toChanges(dto, current),
        tx,
      );
      await this.audit.record(
        {
          ...auditTarget(alert, action, user),
          action: action.status === current.status ? 'UPDATE' : 'STATUS_CHANGE',
          oldValue: audited(current),
          newValue: audited(action),
        },
        tx,
      );
      return { ...action, alert };
    });
  }

  private async alertInScope(id: string, user: AuthUser): Promise<AlertRef> {
    const alert = await this.dao.findAlert(id);
    if (!alert) throw new NotFoundException('Alert not found.');
    await this.scope.assertIesAccess(user, alert.iesId);
    return alert;
  }

  private async assertAssignable(
    assigneeId: string | null | undefined,
    { iesId }: AlertRef,
  ) {
    if (!assigneeId) return;
    if (await this.dao.canBeAssigned(assigneeId, iesId)) return;
    throw new BadRequestException(
      'The assignee must be an active administrator or operator of the IES.',
    );
  }
}

/** Completing an action stamps the date; reopening it clears the date. */
function toChanges(
  { dueDate, ...dto }: UpdateAlertActionDto,
  current: AlertAction,
): AlertActionChanges {
  const changes: AlertActionChanges = { ...dto };
  if (dueDate !== undefined) {
    changes.dueDate = dueDate ? new Date(dueDate) : null;
  }
  if (!dto.status || dto.status === current.status) return changes;
  changes.completedAt =
    dto.status === FollowUpStatus.CLOSED ? new Date() : null;
  return changes;
}

function auditTarget(alert: AlertRef, action: AlertAction, user: AuthUser) {
  return {
    userId: user.id,
    iesId: alert.iesId,
    studentId: alert.beneficiaryId,
    entity: AUDIT_ENTITY,
    entityId: action.id,
  };
}

function audited({ description, assigneeId, dueDate, status }: AlertAction) {
  return { description, assigneeId, dueDate, status };
}
