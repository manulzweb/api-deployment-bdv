import { PeriodStatus } from '../../../common/enums/index.js';
import type { Page } from '../../../common/dto/page.js';
import { toPage } from '../../../common/utils/to-page.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../../common/ports/transaction-runner.js';
import {
  PERIOD_AUDIT_ENTITY,
  type AcademicPeriod,
  type DateWindow,
  type PeriodCalendar,
} from '../academic-periods.types.js';
import type { CreatePeriodDto } from '../dto/create-period.dto.js';
import type { PeriodQueryDto } from '../dto/period-query.dto.js';
import type { UpdatePeriodDto } from '../dto/update-period.dto.js';
import { AcademicPeriodDao } from '../dao/academic-period.dao.js';
import {
  assertCoherentCalendar,
  resolveCutoffs,
} from '../rules/period-calendar.js';

type PeriodChanges = Omit<UpdatePeriodDto, 'reason'>;

/** Registration, queries and editing of academic periods. */
@Injectable()
export class AcademicPeriodsService {
  constructor(
    private readonly periodDao: AcademicPeriodDao,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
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
      await this.assertCalendarTargets(dto.gradeCutoffWindows ?? [], tx);

      const created = await this.periodDao.create(period, tx);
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

  async calendars(period: AcademicPeriod, iesIds: string[]) {
    const scopes = [...new Set(iesIds)];
    const models = period.gradeCutoffWindows.some((w) => w.modelId)
      ? await this.periodDao.calendarModels(scopes, period.startDate)
      : [];
    return new Map(
      scopes.map((id) => [
        id,
        resolveCutoffs(
          period.gradeCutoffWindows,
          id,
          models.filter((m) => m.iesId === id),
        ),
      ]),
    );
  }

  async forUser(period: AcademicPeriod, user: AuthUser) {
    if (user.scope.type === 'GLOBAL') return period;
    const id = user.scope.iesId;
    const windows = id
      ? (await this.calendars(period, [id])).get(id)
      : undefined;
    return { ...period, gradeCutoffWindows: windows ?? [] };
  }

  async findAll(
    { page, limit, ...filter }: PeriodQueryDto,
    user?: AuthUser,
  ): Promise<Page<AcademicPeriod>> {
    const { data, total } = await this.periodDao.findAll(filter, {
      page,
      limit,
    });
    return toPage(
      user
        ? await Promise.all(data.map((period) => this.forUser(period, user)))
        : data,
      total,
      { page, limit },
    );
  }

  async findOne(id: string, tx?: Transaction): Promise<AcademicPeriod> {
    const period = await this.periodDao.findById(id, tx);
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
      await this.periodDao.lockForChange(id, tx);
      const current = await this.findOne(id, tx);
      assertCalendarIsEditable(current, changes);
      if (Object.keys(changes).some((key) => key !== 'code'))
        assertCoherentCalendar(mergeCalendar(current, changes));
      if (changes.gradeCutoffWindows)
        await this.assertCalendarTargets(changes.gradeCutoffWindows, tx);
      if (changes.selfReportWindows)
        await this.assertAnsweredWindowsKept(id, changes.selfReportWindows, tx);
      if (changes.code) {
        await this.assertCodeIsAvailable(changes.code, tx, id);
      }

      const updated = await this.periodDao.update(id, changes, tx);
      await this.audit.record(
        {
          userId: user.id,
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

  /**
   * A report is unique per window name: renaming or removing an answered
   * window would let a student answer it again.
   */
  private async assertAnsweredWindowsKept(
    periodId: string,
    windows: DateWindow[],
    tx: Transaction,
  ): Promise<void> {
    const names = new Set(windows.map(({ name }) => name));
    const answered = await this.periodDao.answeredSelfReportWindows(
      periodId,
      tx,
    );
    const missing = answered.filter((name) => !names.has(name));
    if (missing.length) {
      throw new ConflictException(
        `Self-report windows with answers cannot be renamed or removed: ${missing.join(', ')}.`,
      );
    }
  }

  private async assertCalendarTargets(windows: DateWindow[], tx: Transaction) {
    const modelIds = new Set<string>();
    const iesIds = new Set<string>();
    for (const window of windows) {
      if (window.modelId) modelIds.add(window.modelId);
      if (window.iesId) iesIds.add(window.iesId);
    }
    if (!modelIds.size) return;
    if (
      !(await this.periodDao.hasCalendarTargets([...modelIds], [...iesIds], tx))
    ) {
      throw new BadRequestException(
        'Each cutoff must reference an existing cutoff model and, for overrides, an existing institution.',
      );
    }
  }

  private async assertCodeIsAvailable(
    code: string,
    tx: Transaction,
    ownId?: string,
  ): Promise<void> {
    const existing = await this.periodDao.findByCode(code, tx);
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
