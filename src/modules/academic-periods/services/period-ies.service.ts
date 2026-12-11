import { PeriodStatus } from '../../../common/enums/index.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { ScopeService } from '../../auth/index.js';
import { AuditLogWriter } from '../../../common/ports/audit-log-writer.js';
import type { AuditAction } from '../../../generated/prisma/enums.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../../common/ports/transaction-runner.js';
import { IesService } from '../../ies/ies.service.js';
import type {
  AcademicPeriod,
  PeriodIesConfig,
} from '../academic-periods.types.js';
import type { ClosePeriodDto } from '../dto/close-period.dto.js';
import type { ExtendDeadlineDto } from '../dto/extend-deadline.dto.js';
import { AcademicPeriodsRepository } from '../repositories/academic-periods.repository.js';
import {
  PeriodIesConfigRepository,
  type PeriodIesChanges,
  type PeriodIesKey,
} from '../repositories/period-ies-config.repository.js';
import { getEffectiveDeadline } from '../rules/effective-deadline.js';
import { AcademicPeriodsService } from './academic-periods.service.js';

const AUDIT_ENTITY = 'period_ies_configs';

interface ChangeContext {
  user: AuthUser;
  previous: PeriodIesConfig | null;
  action: AuditAction;
  reason?: string | null;
}

/** Exceptions that apply to a single IES within a period. */
@Injectable()
export class PeriodIesService {
  constructor(
    private readonly periods: AcademicPeriodsService,
    private readonly periodsRepository: AcademicPeriodsRepository,
    private readonly configs: PeriodIesConfigRepository,
    private readonly ies: IesService,
    private readonly scope: ScopeService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogWriter,
  ) {}

  /** Gives an IES more time to submit its grades. */
  extendDeadline(
    key: PeriodIesKey,
    { newDeadline, reason }: ExtendDeadlineDto,
    user: AuthUser,
  ): Promise<PeriodIesConfig> {
    return this.transactions.run(async (tx) => {
      const { period, config } = await this.load(key, tx);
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

  /** Closes the period for one IES, which must be within the user's scope. */
  async close(
    key: PeriodIesKey,
    { reason }: ClosePeriodDto,
    user: AuthUser,
  ): Promise<PeriodIesConfig> {
    await this.scope.assertIesAccess(user, key.iesId);

    return this.transactions.run(async (tx) => {
      const { period, config } = await this.load(key, tx);
      if (period.status !== PeriodStatus.OPEN) {
        throw new ConflictException(
          `Only an OPEN period can be closed for an IES (current status: ${period.status}).`,
        );
      }
      assertNotClosedForIes(config);

      return this.save(
        key,
        {
          closed: true,
          closedAt: new Date(),
          closingReason: reason ?? null,
        },
        { user, previous: config, action: 'STATUS_CHANGE', reason: reason },
        tx,
      );
    });
  }

  /** Tells other modules whether an IES can write grades at a given moment. */
  async canWriteGrades(
    key: PeriodIesKey,
    referenceDate = new Date(),
  ): Promise<boolean> {
    const period = await this.periodsRepository.findById(key.periodId);
    if (period?.status !== PeriodStatus.OPEN) return false;

    const config = await this.configs.find(key);
    return (
      !config?.closed && referenceDate <= getEffectiveDeadline(period, config)
    );
  }

  private async load(
    key: PeriodIesKey,
    tx: Transaction,
  ): Promise<{ period: AcademicPeriod; config: PeriodIesConfig | null }> {
    if (!(await this.ies.exists(key.iesId, tx))) {
      throw new NotFoundException(`IES "${key.iesId}" does not exist.`);
    }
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
        userRole: user.role,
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
