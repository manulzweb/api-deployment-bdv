import { PeriodStatus } from '../../../common/enums/index.js';
import type { AuthUser } from '../../../common/decorators/index.js';
import { ConflictException, Injectable } from '@nestjs/common';
import { AuditLogWriter } from '../../../common/ports/audit-log-writer.js';
import type { AuditAction } from '../../../generated/prisma/enums.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import { TransactionRunner } from '../../../common/ports/transaction-runner.js';
import {
  ACADEMIC_PERIOD_OPENED_EVENT,
  PERIOD_AUDIT_ENTITY,
  type AcademicPeriod,
  type AcademicPeriodOpenedEvent,
} from '../academic-periods.types.js';
import type { ClosePeriodDto } from '../dto/close-period.dto.js';
import type { ReopenPeriodDto } from '../dto/reopen-period.dto.js';
import { AcademicPeriodsRepository } from '../repositories/academic-periods.repository.js';
import { AcademicPeriodsService } from './academic-periods.service.js';

interface Transition {
  from: PeriodStatus;
  to: PeriodStatus;
  action: AuditAction;
  reason?: string | null;
}

/** Status changes: SCHEDULED → OPEN → CLOSED → OPEN. */
@Injectable()
export class PeriodLifecycleService {
  constructor(
    private readonly periods: AcademicPeriodsService,
    private readonly repository: AcademicPeriodsRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogWriter,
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

  close(
    id: string,
    { reason }: ClosePeriodDto,
    user: AuthUser,
  ): Promise<AcademicPeriod> {
    return this.transition(id, user, {
      from: PeriodStatus.OPEN,
      to: PeriodStatus.CLOSED,
      action: 'STATUS_CHANGE',
      reason: reason,
    });
  }

  reopen(
    id: string,
    { reason }: ReopenPeriodDto,
    user: AuthUser,
  ): Promise<AcademicPeriod> {
    return this.transition(id, user, {
      from: PeriodStatus.CLOSED,
      to: PeriodStatus.OPEN,
      action: 'PERIOD_REOPEN',
      reason: reason,
    });
  }

  private transition(
    id: string,
    user: AuthUser,
    { from, to, action, reason }: Transition,
  ): Promise<AcademicPeriod> {
    return this.transactions.run(async (tx) => {
      const current = await this.periods.findOne(id, tx);
      if (current.status !== from) {
        throw new ConflictException(
          `The period must be ${from} to become ${to} (current status: ${current.status}).`,
        );
      }

      const updated = await this.repository.update(id, { status: to }, tx);
      await this.audit.record(
        {
          userId: user.id,
          userRole: user.role,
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
    });
  }
}
