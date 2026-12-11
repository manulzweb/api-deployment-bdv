import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Usuario } from '../../auth/index.js';
import { AuditLogger } from '../../common/audit/audit-logger.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../common/persistence/transaction-runner.js';
import {
  PERIOD_AUDIT_ENTITY,
  type AcademicPeriod,
  type PeriodCalendar,
} from '../academic-periods.types.js';
import type { CreatePeriodDto } from '../dto/create-period.dto.js';
import type { PeriodQueryDto } from '../dto/period-query.dto.js';
import type { UpdatePeriodDto } from '../dto/update-period.dto.js';
import { AcademicPeriodsRepository } from '../repositories/academic-periods.repository.js';
import { assertCoherentCalendar } from '../rules/period-calendar.js';

type PeriodChanges = Omit<UpdatePeriodDto, 'motivo'>;

/** Registration, queries and editing of academic periods. */
@Injectable()
export class AcademicPeriodsService {
  constructor(
    private readonly repository: AcademicPeriodsRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  /** Registers a period, which starts as PROGRAMADO. */
  async create(dto: CreatePeriodDto, user: Usuario): Promise<AcademicPeriod> {
    const period = {
      ...dto,
      ventanasCargaCortes: dto.ventanasCargaCortes ?? [],
      ventanasAutorreportes: dto.ventanasAutorreportes ?? [],
      estado: 'PROGRAMADO' as const,
    };
    assertCoherentCalendar(period);

    return this.transactions.run(async (tx) => {
      await this.assertCodeIsAvailable(dto.codigo, tx);

      const created = await this.repository.create(period, tx);
      await this.audit.record(
        {
          userId: user.id,
          action: 'CREATE',
          entity: PERIOD_AUDIT_ENTITY,
          entityId: created.id,
          newValue: created,
        },
        tx,
      );
      return created;
    });
  }

  findAll(query: PeriodQueryDto): Promise<AcademicPeriod[]> {
    return this.repository.findAll(query);
  }

  async findOne(id: string, tx?: Transaction): Promise<AcademicPeriod> {
    const period = await this.repository.findById(id, tx);
    if (!period) {
      throw new NotFoundException(
        `No existe un periodo académico con id "${id}".`,
      );
    }
    return period;
  }

  /** Edits a period. The calendar of a CERRADO period is locked. */
  update(
    id: string,
    dto: UpdatePeriodDto,
    user: Usuario,
  ): Promise<AcademicPeriod> {
    const { motivo, ...changes } = dto;

    return this.transactions.run(async (tx) => {
      const current = await this.findOne(id, tx);
      assertCalendarIsEditable(current, changes);
      assertCoherentCalendar(mergeCalendar(current, changes));
      if (changes.codigo) {
        await this.assertCodeIsAvailable(changes.codigo, tx, id);
      }

      const updated = await this.repository.update(id, changes, tx);
      await this.audit.record(
        {
          userId: user.id,
          action: 'UPDATE',
          entity: PERIOD_AUDIT_ENTITY,
          entityId: id,
          oldValue: current,
          newValue: updated,
          reason: motivo,
        },
        tx,
      );
      return updated;
    });
  }

  private async assertCodeIsAvailable(
    code: string,
    tx: Transaction,
    ownId?: string,
  ): Promise<void> {
    const existing = await this.repository.findByCode(code, tx);
    if (existing && existing.id !== ownId) {
      throw new ConflictException(
        `Ya existe un periodo académico con el código "${code}".`,
      );
    }
  }
}

function assertCalendarIsEditable(
  { estado }: AcademicPeriod,
  { codigo: _codigo, ...calendarChanges }: PeriodChanges,
): void {
  const changesCalendar = Object.values(calendarChanges).some(
    (value) => value !== undefined,
  );
  if (estado === 'CERRADO' && changesCalendar) {
    throw new ConflictException(
      'Un periodo CERRADO no permite editar fechas sin una reapertura autorizada.',
    );
  }
}

function mergeCalendar(
  period: AcademicPeriod,
  changes: PeriodChanges,
): PeriodCalendar {
  return {
    fechaInicio: changes.fechaInicio ?? period.fechaInicio,
    fechaFin: changes.fechaFin ?? period.fechaFin,
    fechaCierre: changes.fechaCierre ?? period.fechaCierre,
    ventanasCargaCortes:
      changes.ventanasCargaCortes ?? period.ventanasCargaCortes,
    ventanasAutorreportes:
      changes.ventanasAutorreportes ?? period.ventanasAutorreportes,
  };
}
