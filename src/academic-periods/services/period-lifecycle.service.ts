import { ConflictException, Injectable } from '@nestjs/common';
import type { Usuario } from '../../auth/index.js';
import {
  AuditLogger,
  type AuditedAction,
} from '../../common/audit/audit-logger.js';
import { EventPublisher } from '../../common/events/event-publisher.js';
import { TransactionRunner } from '../../common/persistence/transaction-runner.js';
import {
  ACADEMIC_PERIOD_OPENED_EVENT,
  PERIOD_AUDIT_ENTITY,
  type AcademicPeriod,
  type AcademicPeriodOpenedEvent,
  type PeriodStatus,
} from '../academic-periods.types.js';
import type { ClosePeriodDto } from '../dto/close-period.dto.js';
import type { ReopenPeriodDto } from '../dto/reopen-period.dto.js';
import { AcademicPeriodsRepository } from '../repositories/academic-periods.repository.js';
import { AcademicPeriodsService } from './academic-periods.service.js';

interface Transition {
  from: PeriodStatus;
  to: PeriodStatus;
  action: AuditedAction;
  reason?: string | null;
}

/** Status changes: PROGRAMADO → ABIERTO → CERRADO → ABIERTO. */
@Injectable()
export class PeriodLifecycleService {
  constructor(
    private readonly periods: AcademicPeriodsService,
    private readonly repository: AcademicPeriodsRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly events: EventPublisher,
  ) {}

  async open(id: string, user: Usuario): Promise<AcademicPeriod> {
    const opened = await this.transition(id, user, {
      from: 'PROGRAMADO',
      to: 'ABIERTO',
      action: 'STATUS_CHANGE',
    });

    // Published once the transaction has finished.
    const event: AcademicPeriodOpenedEvent = {
      periodoId: opened.id,
      codigo: opened.codigo,
      usuarioId: user.id,
      openedAt: new Date(),
    };
    await this.events.publish(ACADEMIC_PERIOD_OPENED_EVENT, event);
    return opened;
  }

  close(
    id: string,
    { motivo }: ClosePeriodDto,
    user: Usuario,
  ): Promise<AcademicPeriod> {
    return this.transition(id, user, {
      from: 'ABIERTO',
      to: 'CERRADO',
      action: 'STATUS_CHANGE',
      reason: motivo,
    });
  }

  reopen(
    id: string,
    { motivo }: ReopenPeriodDto,
    user: Usuario,
  ): Promise<AcademicPeriod> {
    return this.transition(id, user, {
      from: 'CERRADO',
      to: 'ABIERTO',
      action: 'PERIOD_REOPEN',
      reason: motivo,
    });
  }

  private transition(
    id: string,
    user: Usuario,
    { from, to, action, reason }: Transition,
  ): Promise<AcademicPeriod> {
    return this.transactions.run(async (tx) => {
      const current = await this.periods.findOne(id, tx);
      if (current.estado !== from) {
        throw new ConflictException(
          `El periodo debe estar ${from} para pasar a ${to} (estado actual: ${current.estado}).`,
        );
      }

      const updated = await this.repository.update(id, { estado: to }, tx);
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
    });
  }
}
