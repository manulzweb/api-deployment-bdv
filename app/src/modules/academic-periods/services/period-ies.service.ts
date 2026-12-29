import { PeriodStatus } from '../../../common/enums/index.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { ScopeService } from '../../auth/index.js';
import {
  AuditLogger,
  type AuditedAction,
} from '../../../common/ports/audit-logger.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../../common/ports/transaction-runner.js';
import { IesService } from '../../ies/ies.service.js';
import {
  PERIOD_IES_CLOSED_EVENT,
  type AcademicPeriod,
  type PeriodIesClosedEvent,
  type PeriodIesConfig,
} from '../academic-periods.types.js';
import type { ClosePeriodDto } from '../dto/close-period.dto.js';
import type { RejectClosureDto } from '../dto/reject-closure.dto.js';
import type { ExtendDeadlineDto } from '../dto/extend-deadline.dto.js';
import { AcademicPeriodDao } from '../dao/academic-period.dao.js';
import {
  PeriodIesConfigDao,
  type PeriodIesChanges,
  type PeriodIesKey,
} from '../dao/period-ies-config.dao.js';
import { getEffectiveDeadline } from '../rules/effective-deadline.js';
import { assertNoPendingTracking } from '../rules/pending-tracking.js';
import { AcademicPeriodsService } from './academic-periods.service.js';

const AUDIT_ENTITY = 'period_ies_configs';

interface ChangeContext {
  user: AuthUser;
  previous: PeriodIesConfig | null;
  action: AuditedAction;
  reason?: string | null;
}

/** Exceptions that apply to a single IES within a period. */
@Injectable()
export class PeriodIesService {
  constructor(
    private readonly periods: AcademicPeriodsService,
    private readonly periodDao: AcademicPeriodDao,
    private readonly configs: PeriodIesConfigDao,
    private readonly ies: IesService,
    private readonly scope: ScopeService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
    private readonly events: EventPublisher,
  ) {}

  /** Gives an IES more time to submit its grades. */
  extendDeadline(
    key: PeriodIesKey,
    { newDeadline, reason }: ExtendDeadlineDto,
    user: AuthUser,
  ): Promise<PeriodIesConfig> {
    return this.transactions.run(async (tx) => {
      const { period, config } = await this.lock(key, tx);
      if (period.status === PeriodStatus.CLOSED) {
        throw new ConflictException(
          'The deadline of a CLOSED period cannot be extended; reopen it first.',
        );
      }
      assertNotClosedForIes(config);
      if (newDeadline <= getEffectiveDeadline(period, config)) {
        throw new BadRequestException(
          'newDeadline must be after the current deadline of the IES.',
        );
      }

      return this.save(
        key,
        { extendedDeadline: newDeadline, extensionReason: reason },
        { user, previous: config, action: 'UPDATE', reason: reason },
        tx,
      );
    });
  }

  /** Requests closure for the IES associated with the operator. */
  async requestClosure(
    key: PeriodIesKey,
    { reason }: ClosePeriodDto,
    user: AuthUser,
  ): Promise<PeriodIesConfig> {
    await this.scope.assertIesAccess(user, key.iesId);

    return this.transactions.run(async (tx) => {
      const { period, config } = await this.lock(key, tx);
      if (period.status !== PeriodStatus.OPEN) {
        throw new ConflictException(
          `Only an OPEN period can receive a closure request (current status: ${period.status}).`,
        );
      }
      assertNotClosedForIes(config);
      assertNoPendingClosureRequest(config);

      return this.save(
        key,
        {
          closureRequestedAt: new Date(),
          closureRequestedById: user.id,
          closureRequestReason: reason ?? null,
        },
        { user, previous: config, action: 'STATUS_CHANGE', reason: reason },
        tx,
      );
    });
  }

  /**
   * Approves a pending closure request. Every active student must have the
   * tracking record closed.
   */
  async approveClosure(
    key: PeriodIesKey,
    { reason }: ClosePeriodDto,
    user: AuthUser,
  ): Promise<PeriodIesConfig> {
    const saved = await this.transactions.run(async (tx) => {
      const { period, config } = await this.lock(key, tx);
      if (period.status !== PeriodStatus.OPEN) {
        throw new ConflictException(
          'Only an OPEN period can be closed for an IES.',
        );
      }
      assertNotClosedForIes(config);
      assertPendingClosureRequest(config);
      assertNoPendingTracking(
        await this.periodDao.countPendingTracking(key, tx),
      );

      return this.save(
        key,
        {
          closed: true,
          closedAt: new Date(),
          closingReason: reason ?? config.closureRequestReason,
        },
        {
          user,
          previous: config,
          action: 'STATUS_CHANGE',
          reason: reason ?? config.closureRequestReason,
        },
        tx,
      );
    });

    const event: PeriodIesClosedEvent = {
      periodId: key.periodId,
      iesId: key.iesId,
      userId: user.id,
      closedAt: saved.closedAt ?? new Date(),
    };
    await this.events.publish(PERIOD_IES_CLOSED_EVENT, event);
    return saved;
  }

  /** Rejects a pending closure request and records the rejection reason. */
  async rejectClosure(
    key: PeriodIesKey,
    { reason }: RejectClosureDto,
    user: AuthUser,
  ): Promise<PeriodIesConfig> {
    return this.transactions.run(async (tx) => {
      const { config } = await this.lock(key, tx);
      assertNotClosedForIes(config);
      assertPendingClosureRequest(config);
      return this.save(
        key,
        {
          closureRequestedAt: null,
          closureRequestedById: null,
          closureRequestReason: null,
        },
        { user, previous: config, action: 'STATUS_CHANGE', reason },
        tx,
      );
    });
  }

  /** Tells other modules whether an IES can write grades at a given moment. */
  async canWriteGrades(
    key: PeriodIesKey,
    referenceDate = new Date(),
  ): Promise<boolean> {
    const period = await this.periodDao.findById(key.periodId);
    if (period?.status !== PeriodStatus.OPEN) return false;

    const config = await this.configs.find(key);
    return (
      !config?.closed && referenceDate <= getEffectiveDeadline(period, config)
    );
  }

  /** Whether the period is closed globally or specifically for the IES. */
  async isClosedForIes(key: PeriodIesKey): Promise<boolean> {
    const period = await this.periodDao.findById(key.periodId);
    if (!period) return false;
    if (period.status === PeriodStatus.CLOSED) return true;
    const config = await this.configs.find(key);
    return config?.closed === true;
  }

  /**
   * Reads the period and its configuration under the lock of the period: it
   * waits for the writes in progress, even when the configuration of the IES
   * did not exist when they started.
   */
  private async lock(
    key: PeriodIesKey,
    tx: Transaction,
  ): Promise<{ period: AcademicPeriod; config: PeriodIesConfig | null }> {
    if (!(await this.ies.exists(key.iesId, tx))) {
      throw new NotFoundException(`IES "${key.iesId}" does not exist.`);
    }
    await this.periodDao.lockForChange(key.periodId, tx);
    return {
      period: await this.periods.findOne(key.periodId, tx),
      config: await this.configs.find(key, tx),
    };
  }

  private async save(
    key: PeriodIesKey,
    changes: PeriodIesChanges,
    { user, previous, action, reason }: ChangeContext,
    tx: Transaction,
  ): Promise<PeriodIesConfig> {
    const saved = await this.configs.upsert(key, changes, tx);

    await this.audit.record(
      {
        userId: user.id,
        action,
        entity: AUDIT_ENTITY,
        entityId: saved.id,
        iesId: key.iesId,
        oldValue: previous,
        newValue: saved,
        reason,
      },
      tx,
    );
    return saved;
  }
}

function assertNotClosedForIes(config: PeriodIesConfig | null): void {
  if (config?.closed) {
    throw new ConflictException('The IES has already closed this period.');
  }
}

function assertNoPendingClosureRequest(config: PeriodIesConfig | null): void {
  if (config?.closureRequestedAt) {
    throw new ConflictException(
      'A closure request is already pending for the IES.',
    );
  }
}

function assertPendingClosureRequest(
  config: PeriodIesConfig | null,
): asserts config is PeriodIesConfig {
  if (!config?.closureRequestedAt || !config.closureRequestedById) {
    throw new ConflictException(
      'There is no pending closure request for the IES.',
    );
  }
}
