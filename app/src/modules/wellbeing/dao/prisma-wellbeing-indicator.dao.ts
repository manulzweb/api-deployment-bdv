import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  WellbeingDimension,
  WellbeingScale,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { conflictOnDuplicate } from '../../../database/unique-conflict.js';
import {
  Prisma as TenantPrisma,
  type WellbeingDimension as TenantDimension,
  type WellbeingScale as TenantScale,
} from '../../../generated/prisma-tenant/client.js';
import type { WellbeingIndicator } from '../wellbeing.types.js';
import {
  WellbeingIndicatorDao,
  type NewWellbeingIndicator,
  type PeriodWriteState,
  type WellbeingHistoryFilter,
  type WellbeingIndicatorChanges,
} from './wellbeing-indicator.dao.js';

type TenantClient = TenantPrisma.TransactionClient;

const withRecord = {
  trackingRecord: { select: { beneficiaryId: true, periodId: true } },
} satisfies TenantPrisma.WellbeingIndicatorInclude;

type WellbeingRow = TenantPrisma.WellbeingIndicatorGetPayload<{
  include: typeof withRecord;
}>;

const CLOSED_STATUS = 'CLOSED';

const DUPLICATE_INDICATOR =
  'The tracking record already has this indicator: correct it with PATCH instead.';

const DIMENSION_FROM_ROW: Record<TenantDimension, WellbeingDimension> = {
  WELLBEING: WellbeingDimension.WELLBEING,
  LIFE_PROJECT: WellbeingDimension.LIFE_PROJECT,
};

const DIMENSION_TO_ROW: Record<WellbeingDimension, TenantDimension> = {
  [WellbeingDimension.WELLBEING]: 'WELLBEING',
  [WellbeingDimension.LIFE_PROJECT]: 'LIFE_PROJECT',
};

const SCALE_FROM_ROW: Record<TenantScale, WellbeingScale> = {
  LEVEL: WellbeingScale.LEVEL,
  NUMERIC: WellbeingScale.NUMERIC,
};

const SCALE_TO_ROW: Record<WellbeingScale, TenantScale> = {
  [WellbeingScale.LEVEL]: 'LEVEL',
  [WellbeingScale.NUMERIC]: 'NUMERIC',
};

/** Read-only page queries: one snapshot, no serialization failures. */
const SNAPSHOT_READ = {
  isolationLevel: TenantPrisma.TransactionIsolationLevel.RepeatableRead,
};

/** Same order on every page: by dimension, indicator and id. */
const RECORD_ORDER = [
  { dimension: 'asc' },
  { indicator: 'asc' },
  { id: 'asc' },
] satisfies TenantPrisma.WellbeingIndicatorOrderByWithRelationInput[];

/** Newest registrations first; the id breaks ties. */
const HISTORY_ORDER = [
  { createdAt: 'desc' },
  { id: 'asc' },
] satisfies TenantPrisma.WellbeingIndicatorOrderByWithRelationInput[];

@Injectable()
export class PrismaWellbeingIndicatorDao extends WellbeingIndicatorDao {
  constructor(private readonly tenants: TenantPrismaService) {
    super();
  }

  async frequency(iesId: string, id: string, tx?: Transaction) {
    const schema = TenantPrisma.raw(
      '"' + (await this.tenants.schemaOf(iesId)) + '"',
    );
    const db = tx ? asTenant(tx) : await this.tenants.forIes(iesId);
    const rows = await db.$queryRaw<
      { months: number | null; startDate: Date; endDate: Date }[]
    >`
      SELECT f.months,p.start_date AS "startDate",p.end_date AS "endDate"
      FROM ${schema}.tracking_records t JOIN public.academic_periods p ON p.id=t.period_id
      LEFT JOIN ${schema}.wellbeing_frequencies f ON f.tracking_record_id=t.id WHERE t.id=${id}`;
    if (!rows[0]) throw new Error('Missing academic period for wellbeing.');
    return rows[0];
  }

  async setFrequency(
    iesId: string,
    id: string,
    months: number,
    tx: Transaction,
  ) {
    const schema = TenantPrisma.raw(
      '"' + (await this.tenants.schemaOf(iesId)) + '"',
    );
    return (
      (await asTenant(tx).$executeRaw`
      INSERT INTO ${schema}.wellbeing_frequencies(tracking_record_id, months)
      SELECT ${id}, ${months} WHERE NOT EXISTS
        (SELECT 1 FROM ${schema}.wellbeing_indicators WHERE tracking_record_id=${id})
      ON CONFLICT(tracking_record_id) DO UPDATE SET months=EXCLUDED.months`) ===
      1
    );
  }

  async lockPeriodForWrite(
    iesId: string,
    periodId: string,
    tx: Transaction,
  ): Promise<PeriodWriteState> {
    const client = asTenant(tx);
    // Always the period first and then its configuration: the closures
    // update one row each and never lock the tracking records.
    const periods = await client.$queryRaw<{ status: string }[]>(
      TenantPrisma.sql`SELECT status::text AS status FROM public.academic_periods
        WHERE id = ${periodId} FOR SHARE`,
    );
    const configs = await client.$queryRaw<{ closed: boolean }[]>(
      TenantPrisma.sql`SELECT closed FROM public.period_ies_configs
        WHERE period_id = ${periodId} AND ies_id = ${iesId} FOR SHARE`,
    );
    return {
      globallyClosed: periods[0]?.status === CLOSED_STATUS,
      closedForIes: configs[0]?.closed === true,
    };
  }

  async findInRecord(
    iesId: string,
    trackingRecordId: string,
    id: string,
    tx?: Transaction,
  ): Promise<WellbeingIndicator | null> {
    const client = tx ? asTenant(tx) : await this.tenants.forIes(iesId);
    const row = await client.wellbeingIndicator.findFirst({
      where: { id, trackingRecordId },
      include: withRecord,
    });
    return row ? toWellbeingIndicator(iesId, row) : null;
  }

  async findByIndicator(
    iesId: string,
    trackingRecordId: string,
    indicator: string,
    tx: Transaction,
    cycle: number,
  ): Promise<WellbeingIndicator | null> {
    const row = await asTenant(tx).wellbeingIndicator.findUnique({
      where: {
        trackingRecordId_indicator_cycle: {
          trackingRecordId,
          indicator,
          cycle,
        },
      },
      include: withRecord,
    });
    return row ? toWellbeingIndicator(iesId, row) : null;
  }

  async create(
    iesId: string,
    input: NewWellbeingIndicator,
    tx: Transaction,
  ): Promise<WellbeingIndicator> {
    const row = await conflictOnDuplicate(
      asTenant(tx).wellbeingIndicator.create({
        data: {
          trackingRecordId: input.trackingRecordId,
          cycle: input.cycle,
          dimension: DIMENSION_TO_ROW[input.dimension],
          indicator: input.indicator,
          scale: SCALE_TO_ROW[input.scale],
          value: input.value,
          notes: input.notes,
          registeredById: input.userId,
          updatedById: input.userId,
        },
        include: withRecord,
      }),
      DUPLICATE_INDICATOR,
    );
    return toWellbeingIndicator(iesId, row);
  }

  async update(
    iesId: string,
    id: string,
    changes: WellbeingIndicatorChanges,
    tx: Transaction,
  ): Promise<WellbeingIndicator> {
    const row = await asTenant(tx).wellbeingIndicator.update({
      where: { id },
      data: {
        scale: SCALE_TO_ROW[changes.scale],
        value: changes.value,
        notes: changes.notes,
        updatedById: changes.userId,
      },
      include: withRecord,
    });
    return toWellbeingIndicator(iesId, row);
  }

  async listByRecord(
    iesId: string,
    trackingRecordId: string,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<WellbeingIndicator>> {
    return this.findPage(iesId, { trackingRecordId }, RECORD_ORDER, pagination);
  }

  async listHistory(
    iesId: string,
    filter: WellbeingHistoryFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<WellbeingIndicator>> {
    const where: TenantPrisma.WellbeingIndicatorWhereInput = {
      trackingRecord: {
        beneficiaryId: filter.beneficiaryId,
        periodId: filter.periodId,
      },
      dimension: filter.dimension && DIMENSION_TO_ROW[filter.dimension],
      indicator: filter.indicator,
      createdAt: { gte: filter.from, lte: filter.to },
    };
    return this.findPage(iesId, where, HISTORY_ORDER, pagination);
  }

  /**
   * One page and its total from the same snapshot: under REPEATABLE READ both
   * queries see the data as of the first one, so `total` matches `data`.
   */
  private async findPage(
    iesId: string,
    where: TenantPrisma.WellbeingIndicatorWhereInput,
    orderBy: TenantPrisma.WellbeingIndicatorOrderByWithRelationInput[],
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<WellbeingIndicator>> {
    const client = await this.tenants.forIes(iesId);
    return client.$transaction(async (tx) => {
      const rows = await tx.wellbeingIndicator.findMany({
        where,
        include: withRecord,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      });
      const total = await tx.wellbeingIndicator.count({ where });
      return {
        data: rows.map((row) => toWellbeingIndicator(iesId, row)),
        total,
      };
    }, SNAPSHOT_READ);
  }
}

function asTenant(tx: Transaction): TenantClient {
  return tx as TenantClient;
}

function toWellbeingIndicator(
  iesId: string,
  row: WellbeingRow,
): WellbeingIndicator {
  return {
    id: row.id,
    iesId,
    trackingRecordId: row.trackingRecordId,
    cycle: row.cycle,
    beneficiaryId: row.trackingRecord.beneficiaryId,
    periodId: row.trackingRecord.periodId,
    dimension: DIMENSION_FROM_ROW[row.dimension],
    indicator: row.indicator,
    scale: row.scale ? SCALE_FROM_ROW[row.scale] : null,
    value: row.value,
    notes: row.notes,
    registeredById: row.registeredById,
    updatedById: row.updatedById,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
