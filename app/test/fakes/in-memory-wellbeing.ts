import { ConflictException } from '@nestjs/common';
import type { PageRows } from '../../src/common/dto/page.js';
import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import { WellbeingDimension } from '../../src/common/enums/index.js';
import type { TrackingRecordDao } from '../../src/modules/academic-tracking/dao/tracking-record.dao.js';
import {
  WellbeingIndicatorDao,
  type NewWellbeingIndicator,
  type PeriodWriteState,
  type WellbeingHistoryFilter,
  type WellbeingIndicatorChanges,
} from '../../src/modules/wellbeing/dao/wellbeing-indicator.dao.js';
import type { WellbeingIndicator } from '../../src/modules/wellbeing/wellbeing.types.js';

/** Postgres sorts an enum in the order it was declared, not by name. */
const DIMENSION_ORDER = [
  WellbeingDimension.WELLBEING,
  WellbeingDimension.LIFE_PROJECT,
];

export interface LegacyWellbeingRow {
  trackingRecordId: string;
  dimension: WellbeingDimension;
  indicator: string;
  value: string;
}

/** Wellbeing indicators in memory, reading the records of a tracking DAO. */
export class InMemoryWellbeingIndicatorDao extends WellbeingIndicatorDao {
  private readonly rows = new Map<string, WellbeingIndicator>();
  private sequence = 0;
  private clock = Date.parse('2027-02-01T12:00:00Z');

  /** Closure state that `lockPeriodForWrite` reports, per period. */
  readonly periodStates = new Map<string, PeriodWriteState>();

  constructor(private readonly tracking: TrackingRecordDao) {
    super();
  }

  readonly frequencies = new Map<string, number>();
  async frequency(_iesId: string, id: string) {
    return {
      months: this.frequencies.get(id) ?? null,
      startDate: new Date(Date.now() - 86400000),
      endDate: new Date(Date.now() + 86400000),
    };
  }
  async setFrequency(_iesId: string, id: string, months: number) {
    if ([...this.rows.values()].some((row) => row.trackingRecordId === id))
      return false;
    this.frequencies.set(id, months);
    return true;
  }
  async lockPeriodForWrite(
    _iesId: string,
    periodId: string,
  ): Promise<PeriodWriteState> {
    return (
      this.periodStates.get(periodId) ?? {
        globallyClosed: false,
        closedForIes: false,
      }
    );
  }

  /** Stores a row written before HU-12: no scale and a free indicator name. */
  async seedLegacy(row: LegacyWellbeingRow): Promise<WellbeingIndicator> {
    const record = await this.recordOf(row.trackingRecordId);
    const legacy: WellbeingIndicator = {
      id: this.nextId(),
      iesId: record.iesId,
      trackingRecordId: row.trackingRecordId,
      beneficiaryId: record.beneficiaryId,
      periodId: record.periodId,
      dimension: row.dimension,
      indicator: row.indicator,
      scale: null,
      value: row.value,
      notes: null,
      registeredById: null,
      updatedById: null,
      ...this.timestamps(),
    };
    this.rows.set(legacy.id, legacy);
    return structuredClone(legacy);
  }

  async findInRecord(
    _iesId: string,
    trackingRecordId: string,
    id: string,
  ): Promise<WellbeingIndicator | null> {
    const row = this.rows.get(id);
    return row?.trackingRecordId === trackingRecordId
      ? structuredClone(row)
      : null;
  }

  async findByIndicator(
    _iesId: string,
    trackingRecordId: string,
    indicator: string,
    _tx?: unknown,
    cycle = 1,
  ): Promise<WellbeingIndicator | null> {
    const row = [...this.rows.values()].find(
      (item) =>
        item.trackingRecordId === trackingRecordId &&
        item.indicator === indicator &&
        (item.cycle ?? 1) === cycle,
    );
    return row ? structuredClone(row) : null;
  }

  async create(
    _iesId: string,
    input: NewWellbeingIndicator,
  ): Promise<WellbeingIndicator> {
    if (
      await this.findByIndicator(
        '',
        input.trackingRecordId,
        input.indicator,
        undefined,
        input.cycle,
      )
    ) {
      throw new ConflictException('Duplicate wellbeing indicator.');
    }
    const record = await this.recordOf(input.trackingRecordId);
    const created: WellbeingIndicator = {
      id: this.nextId(),
      iesId: record.iesId,
      trackingRecordId: input.trackingRecordId,
      cycle: input.cycle,
      beneficiaryId: record.beneficiaryId,
      periodId: record.periodId,
      dimension: input.dimension,
      indicator: input.indicator,
      scale: input.scale,
      value: input.value,
      notes: input.notes,
      registeredById: input.userId,
      updatedById: input.userId,
      ...this.timestamps(),
    };
    this.rows.set(created.id, created);
    return structuredClone(created);
  }

  async update(
    _iesId: string,
    id: string,
    changes: WellbeingIndicatorChanges,
  ): Promise<WellbeingIndicator> {
    const row = this.rows.get(id);
    if (!row) throw new Error(`Wellbeing indicator "${id}" missing.`);
    const updated: WellbeingIndicator = {
      ...row,
      scale: changes.scale,
      value: changes.value,
      notes: changes.notes,
      updatedById: changes.userId,
      updatedAt: new Date(this.tick()),
    };
    this.rows.set(id, updated);
    return structuredClone(updated);
  }

  async listByRecord(
    _iesId: string,
    trackingRecordId: string,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<WellbeingIndicator>> {
    const matches = [...this.rows.values()]
      .filter((row) => row.trackingRecordId === trackingRecordId)
      .sort(
        (a, b) =>
          DIMENSION_ORDER.indexOf(a.dimension) -
            DIMENSION_ORDER.indexOf(b.dimension) ||
          a.indicator.localeCompare(b.indicator) ||
          a.id.localeCompare(b.id),
      );
    return slice(matches, pagination);
  }

  async listHistory(
    iesId: string,
    filter: WellbeingHistoryFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<WellbeingIndicator>> {
    const matches = [...this.rows.values()]
      .filter(
        (row) =>
          row.iesId === iesId &&
          row.beneficiaryId === filter.beneficiaryId &&
          (filter.periodId === undefined || row.periodId === filter.periodId) &&
          (filter.dimension === undefined ||
            row.dimension === filter.dimension) &&
          (filter.indicator === undefined ||
            row.indicator === filter.indicator) &&
          (filter.from === undefined || row.createdAt >= filter.from) &&
          (filter.to === undefined || row.createdAt <= filter.to),
      )
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() ||
          a.id.localeCompare(b.id),
      );
    return slice(matches, pagination);
  }

  private async recordOf(trackingRecordId: string) {
    const bundle = await this.tracking.findById(trackingRecordId);
    if (!bundle) throw new Error(`Record "${trackingRecordId}" missing.`);
    return bundle.record;
  }

  private nextId(): string {
    this.sequence += 1;
    return `wellbeing-${String(this.sequence).padStart(4, '0')}`;
  }

  /** Each write one minute after the previous one, so the order is stable. */
  private tick(): number {
    this.clock += 60_000;
    return this.clock;
  }

  private timestamps(): { createdAt: Date; updatedAt: Date } {
    const at = new Date(this.tick());
    return { createdAt: at, updatedAt: at };
  }
}

function slice<T>(rows: T[], { page, limit }: PaginationQueryDto): PageRows<T> {
  const start = (page - 1) * limit;
  return {
    data: rows.slice(start, start + limit).map((row) => structuredClone(row)),
    total: rows.length,
  };
}
