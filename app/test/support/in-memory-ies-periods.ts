import { InMemoryStore } from '../../src/common/utils/in-memory-store.js';
import type { PageRows } from '../../src/common/dto/page.js';
import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import { Global, Module } from '@nestjs/common';
import {
  AuditLogger,
  type AuditEntry,
} from '../../src/common/ports/audit-logger.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../src/common/ports/transaction-runner.js';
import type { Ies } from '../../src/modules/ies/ies.types.js';
import {
  IesDao,
  type IesFilter,
  type NewIes,
} from '../../src/modules/ies/dao/ies.dao.js';
import type {
  AcademicPeriod,
  PeriodIesConfig,
} from '../../src/modules/academic-periods/academic-periods.types.js';
import {
  AcademicPeriodDao,
  type NewPeriod,
  type PeriodFilter,
} from '../../src/modules/academic-periods/dao/academic-period.dao.js';
import {
  PeriodIesConfigDao,
  type PeriodIesChanges,
  type PeriodIesFilter,
  type PeriodIesKey,
} from '../../src/modules/academic-periods/dao/period-ies-config.dao.js';

export class InMemoryIesDao extends IesDao {
  private readonly store = new InMemoryStore<Ies>();
  async create(data: NewIes): Promise<Ies> {
    return this.store.insert(data);
  }
  async findById(id: string): Promise<Ies | null> {
    return this.store.find((row) => row.id === id);
  }
  async findByNit(taxId: string): Promise<Ies | null> {
    return this.store.find(
      (row) => row.taxId.toLowerCase() === taxId.toLowerCase(),
    );
  }
  async findAll(
    { id, status, search }: IesFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<Ies>> {
    const text = search?.toLowerCase() ?? '';
    const matches = this.store
      .filter(
        (row) =>
          (id === undefined || row.id === id) &&
          (status === undefined || row.status === status) &&
          [row.name, row.taxId].some((value) =>
            value.toLowerCase().includes(text),
          ),
      )
      .sort((left, right) => left.name.localeCompare(right.name));
    return pageOf(matches, pagination);
  }
  async update(id: string, changes: Partial<NewIes>): Promise<Ies> {
    return this.store.update(id, changes);
  }
}

export class InMemoryAcademicPeriodDao extends AcademicPeriodDao {
  /** Window names that already have self-reports, by period id. */
  readonly answeredWindows = new Map<string, string[]>();

  async answeredSelfReportWindows(periodId: string) {
    return this.answeredWindows.get(periodId) ?? [];
  }

  /** Active students without a closed record; `null` counts every IES. */
  readonly pendingTracking = new Map<string | null, number>();

  async countPendingTracking({ iesId }: { iesId?: string }) {
    return this.pendingTracking.get(iesId ?? null) ?? 0;
  }

  async hasCalendarTargets() {
    return true;
  }
  async calendarModels(): ReturnType<AcademicPeriodDao['calendarModels']> {
    return [];
  }
  /** Nothing runs concurrently in memory. */
  async lockForClosure(): Promise<void> {}
  private readonly store = new InMemoryStore<AcademicPeriod>();
  async create(data: NewPeriod): Promise<AcademicPeriod> {
    return this.store.insert(data);
  }
  async findById(id: string): Promise<AcademicPeriod | null> {
    return this.store.find((row) => row.id === id);
  }
  async findByCode(code: string): Promise<AcademicPeriod | null> {
    return this.store.find(
      (row) => row.code.toLowerCase() === code.toLowerCase(),
    );
  }
  async findAll(
    { status, search }: PeriodFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<AcademicPeriod>> {
    const text = search?.toLowerCase() ?? '';
    const matches = this.store
      .filter(
        (row) =>
          (status === undefined || row.status === status) &&
          row.code.toLowerCase().includes(text),
      )
      .sort(
        (left, right) => right.startDate.getTime() - left.startDate.getTime(),
      );
    return pageOf(matches, pagination);
  }
  async update(
    id: string,
    changes: Partial<NewPeriod>,
  ): Promise<AcademicPeriod> {
    return this.store.update(id, changes);
  }
}

const CONFIG_DEFAULTS = {
  extendedDeadline: null,
  extensionReason: null,
  closed: false,
  closedAt: null,
  closingReason: null,
  closureRequestedAt: null,
  closureRequestedById: null,
  closureRequestReason: null,
};

export class InMemoryPeriodIesConfigDao extends PeriodIesConfigDao {
  private readonly store = new InMemoryStore<PeriodIesConfig>();
  async findByPeriod(
    { periodId, iesId, pendingClosure }: PeriodIesFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<PeriodIesConfig>> {
    const matches = this.store
      .filter(
        (row) =>
          row.periodId === periodId &&
          (iesId === undefined || row.iesId === iesId) &&
          (pendingClosure === undefined ||
            (row.closureRequestedAt !== null && !row.closed) ===
              pendingClosure),
      )
      .sort(
        (left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
      );
    return pageOf(matches, pagination);
  }
  async find({
    periodId,
    iesId,
  }: PeriodIesKey): Promise<PeriodIesConfig | null> {
    return this.store.find(
      (row) => row.periodId === periodId && row.iesId === iesId,
    );
  }
  async upsert(
    key: PeriodIesKey,
    changes: PeriodIesChanges,
  ): Promise<PeriodIesConfig> {
    const existing = await this.find(key);
    if (existing) return this.store.update(existing.id, changes);
    return this.store.insert({ ...CONFIG_DEFAULTS, ...changes, ...key });
  }
}

export class InMemoryTransactionRunner extends TransactionRunner {
  run<T>(work: (tx: Transaction) => Promise<T>): Promise<T> {
    return work(undefined);
  }
}

export class NoopAuditLogger extends AuditLogger {
  record(_entry: AuditEntry, _tx: Transaction): Promise<void> {
    return Promise.resolve();
  }
}

@Global()
@Module({
  providers: [
    { provide: TransactionRunner, useClass: InMemoryTransactionRunner },
    { provide: AuditLogger, useClass: NoopAuditLogger },
  ],
  exports: [TransactionRunner, AuditLogger],
})
export class InMemoryAuditTransactionModule {}

function pageOf<T>(
  rows: T[],
  { page, limit }: PaginationQueryDto,
): PageRows<T> {
  const start = (page - 1) * limit;
  return { data: rows.slice(start, start + limit), total: rows.length };
}
