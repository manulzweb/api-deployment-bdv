import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AlcanceService, type Usuario } from '../../auth/index.js';
import {
  AuditLogger,
  type AuditedAction,
} from '../../common/audit/audit-logger.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../common/persistence/transaction-runner.js';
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

const AUDIT_ENTITY = 'periodos_ies_config';

interface ChangeContext {
  user: Usuario;
  previous: PeriodIesConfig | null;
  action: AuditedAction;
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
    private readonly scope: AlcanceService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  /** Gives an IES more time to submit its grades. */
  extendDeadline(
    key: PeriodIesKey,
    { nuevaFechaLimite, motivo }: ExtendDeadlineDto,
    user: Usuario,
  ): Promise<PeriodIesConfig> {
    return this.transactions.run(async (tx) => {
      const { period, config } = await this.load(key, tx);
      if (period.estado === 'CERRADO') {
        throw new ConflictException(
          'No se puede ampliar el plazo de un periodo CERRADO; debe reabrirlo primero.',
        );
      }
      assertNotClosedForIes(config);
      if (nuevaFechaLimite <= getEffectiveDeadline(period, config)) {
        throw new BadRequestException(
          'nuevaFechaLimite debe ser posterior a la fecha límite actual de la IES.',
        );
      }

      return this.save(
        key,
        { fechaLimiteExtendida: nuevaFechaLimite, motivoAmpliacion: motivo },
        { user, previous: config, action: 'UPDATE', reason: motivo },
        tx,
      );
    });
  }

  /** Closes the period for one IES, which must be within the user's scope. */
  async close(
    key: PeriodIesKey,
    { motivo }: ClosePeriodDto,
    user: Usuario,
  ): Promise<PeriodIesConfig> {
    await this.scope.asegurarIes(user, key.iesId);

    return this.transactions.run(async (tx) => {
      const { period, config } = await this.load(key, tx);
      if (period.estado !== 'ABIERTO') {
        throw new ConflictException(
          `Solo se puede cerrar por IES un periodo ABIERTO (estado actual: ${period.estado}).`,
        );
      }
      assertNotClosedForIes(config);

      return this.save(
        key,
        {
          cerrado: true,
          fechaCierreIes: new Date(),
          motivoCierre: motivo ?? null,
        },
        { user, previous: config, action: 'STATUS_CHANGE', reason: motivo },
        tx,
      );
    });
  }

  /** Tells other modules whether an IES can write grades at a given moment. */
  async canWriteGrades(
    key: PeriodIesKey,
    referenceDate = new Date(),
  ): Promise<boolean> {
    const period = await this.periodsRepository.findById(key.periodoId);
    if (period?.estado !== 'ABIERTO') return false;

    const config = await this.configs.find(key);
    return (
      !config?.cerrado && referenceDate <= getEffectiveDeadline(period, config)
    );
  }

  private async load(
    key: PeriodIesKey,
    tx: Transaction,
  ): Promise<{ period: AcademicPeriod; config: PeriodIesConfig | null }> {
    if (!(await this.ies.exists(key.iesId, tx))) {
      throw new NotFoundException(`No existe una IES con id "${key.iesId}".`);
    }
    return {
      period: await this.periods.findOne(key.periodoId, tx),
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
  if (config?.cerrado) {
    throw new ConflictException('La IES ya cerró este periodo.');
  }
}
