import { PeriodStatus } from '../../../common/enums/index.js';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { AuditLogWriter } from '../../../common/ports/audit-log-writer.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../../common/ports/transaction-runner.js';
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

type PeriodChanges = Omit<UpdatePeriodDto, 'reason'>;

/** Registration, queries and editing of academic periods. */
@Injectable()
export class AcademicPeriodsService {
  constructor(
    private readonly repository: AcademicPeriodsRepository,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogWriter,
  ) {}

  /** Registers a period, which starts as SCHEDULED. */
  async create(dto: CreatePeriodDto, user: AuthUser): Promise<AcademicPeriod> {
    const period = {
      ...dto,
      gradeCutoffWindows: dto.gradeCutoffWindows ?? [],
      selfReportWindows: dto.selfReportWindows ?? [],
      status: PeriodStatus.SCHEDULED as const,
    };
    assertCoherentCalendar(period);

    return this.transactions.run(async (tx) => {
      await this.assertCodeIsAvailable(dto.code, tx);

      const created = await this.repository.create(period, tx);
      await this.audit.record(
        {
          userId: user.id,
          userRole: user.role,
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
      throw new NotFoundException(`Academic period "${id}" does not exist.`);
    }
    return period;
  }

  /** Edits a period. The calendar of a CLOSED period is locked. */
  update(
    id: string,
    dto: UpdatePeriodDto,
    user: AuthUser,
  ): Promise<AcademicPeriod> {
    const { reason, ...changes } = dto;

    return this.transactions.run(async (tx) => {
      const current = await this.findOne(id, tx);
      assertCalendarIsEditable(current, changes);
      assertCoherentCalendar(mergeCalendar(current, changes));
      if (changes.code) {
        await this.assertCodeIsAvailable(changes.code, tx, id);
      }

      const updated = await this.repository.update(id, changes, tx);
      await this.audit.record(
        {
          userId: user.id,
          userRole: user.role,
          action: 'UPDATE',
          entity: PERIOD_AUDIT_ENTITY,
          entityId: id,
          oldValue: current,
          newValue: updated,
          reason: reason,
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
        `An academic period with code "${code}" already exists.`,
      );
    }
  }
}

function assertCalendarIsEditable(
  { status }: AcademicPeriod,
  { code: _codigo, ...calendarChanges }: PeriodChanges,
): void {
  const changesCalendar = Object.values(calendarChanges).some(
    (value) => value !== undefined,
  );
  if (status === PeriodStatus.CLOSED && changesCalendar) {
    throw new ConflictException(
      'The dates of a CLOSED period cannot be edited until it is reopened.',
    );
  }
}

function mergeCalendar(
  period: AcademicPeriod,
  changes: PeriodChanges,
): PeriodCalendar {
  return {
    startDate: changes.startDate ?? period.startDate,
    endDate: changes.endDate ?? period.endDate,
    gradeDeadline: changes.gradeDeadline ?? period.gradeDeadline,
    gradeCutoffWindows: changes.gradeCutoffWindows ?? period.gradeCutoffWindows,
    selfReportWindows: changes.selfReportWindows ?? period.selfReportWindows,
  };
}
