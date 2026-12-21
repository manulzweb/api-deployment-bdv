import { PeriodStatus } from '../../../common/enums/index.js';
import type { AuthUser } from '../../../common/decorators/index.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  AuditLogger,
  type AuditedAction,
} from '../../../common/ports/audit-logger.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../../common/ports/transaction-runner.js';
import {
  ACADEMIC_PERIOD_CLOSED_EVENT,
  ACADEMIC_PERIOD_OPENED_EVENT,
  PERIOD_AUDIT_ENTITY,
  type AcademicPeriod,
  type AcademicPeriodClosedEvent,
  type AcademicPeriodOpenedEvent,
} from '../academic-periods.types.js';
import type { ClosePeriodDto } from '../dto/close-period.dto.js';
import type { ReopenPeriodDto } from '../dto/reopen-period.dto.js';
import { AcademicPeriodDao } from '../dao/academic-period.dao.js';
import { AcademicPeriodsService } from './academic-periods.service.js';
import { assertCoherentCalendar } from '../rules/period-calendar.js';

interface Transition {
  from: PeriodStatus;
  to: PeriodStatus;
  action: AuditedAction;
  reason?: string | null;
  changes?: Partial<AcademicPeriod>;
}

/** Status changes: SCHEDULED → OPEN → CLOSED → OPEN. */
@Injectable()
export class PeriodLifecycleService {
  constructor(
    private readonly periods: AcademicPeriodsService,
    private readonly periodDao: AcademicPeriodDao,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly events: EventPublisher,
  ) {}

  async open(id: string, user: AuthUser): Promise<AcademicPeriod> {
    const opened = await this.transition(id, user, {
      from: PeriodStatus.SCHEDULED,
      to: PeriodStatus.OPEN,
      action: 'STATUS_CHANGE',
    });

    // Published once the transaction has finished.
    const event: AcademicPeriodOpenedEvent = {
      periodId: opened.id,
      code: opened.code,
      userId: user.id,
      openedAt: new Date(),
    };
    await this.events.publish(ACADEMIC_PERIOD_OPENED_EVENT, event);
    return opened;
  }

  async close(
    id: string,
    { reason }: ClosePeriodDto,
    user: AuthUser,
  ): Promise<AcademicPeriod> {
    const closed = await this.transition(id, user, {
      from: PeriodStatus.OPEN,
      to: PeriodStatus.CLOSED,
      action: 'STATUS_CHANGE',
      reason: reason,
    });

    const event: AcademicPeriodClosedEvent = {
      periodId: closed.id,
      code: closed.code,
      userId: user.id,
      closedAt: new Date(),
    };
    await this.events.publish(ACADEMIC_PERIOD_CLOSED_EVENT, event);
    return closed;
  }

  reopen(
    id: string,
    { reason, gradeDeadline, endDate }: ReopenPeriodDto,
    user: AuthUser,
  ): Promise<AcademicPeriod> {
    return this.transactions.run(async (tx) => {
      const current = await this.periods.findOne(id, tx);
      if (current.status !== PeriodStatus.CLOSED) {
        throw new ConflictException(
          `The period must be ${PeriodStatus.CLOSED} to become ${PeriodStatus.OPEN} (current status: ${current.status}).`,
        );
      }
      if (gradeDeadline <= new Date()) {
        throw new BadRequestException('gradeDeadline must be in the future.');
      }
      const changes = { gradeDeadline, endDate: endDate ?? current.endDate };
      assertCoherentCalendar({ ...current, ...changes });
      return this.saveTransition(
        id,
        user,
        current,
        {
          from: PeriodStatus.CLOSED,
          to: PeriodStatus.OPEN,
          action: 'PERIOD_REOPEN',
          reason: reason,
          changes,
        },
        tx,
      );
    });
  }

  private transition(
    id: string,
    user: AuthUser,
    { from, to, action, reason, changes }: Transition,
  ): Promise<AcademicPeriod> {
    return this.transactions.run(async (tx) => {
      const current = await this.periods.findOne(id, tx);
      if (current.status !== from) {
        throw new ConflictException(
          `The period must be ${from} to become ${to} (current status: ${current.status}).`,
        );
      }

      return this.saveTransition(
        id,
        user,
        current,
        { from, to, action, reason, changes },
        tx,
      );
    });
  }

  private async saveTransition(
    id: string,
    user: AuthUser,
    current: AcademicPeriod,
    { to, action, reason, changes }: Transition,
    tx: Transaction,
  ): Promise<AcademicPeriod> {
    const updated = await this.periodDao.update(
      id,
      { ...changes, status: to },
      tx,
    );
    await this.audit.record(
      {
        userId: user.id,
        action,
        entity: PERIOD_AUDIT_ENTITY,
        entityId: id,
        oldValue: current,
        newValue: updated,
        reason,
      },
      tx,
    );
    return updated;
  }
}
