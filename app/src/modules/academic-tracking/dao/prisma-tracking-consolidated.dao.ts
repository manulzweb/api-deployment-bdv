import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  ACADEMIC_STATUS_IN_PROGRESS,
  type ConsolidatedTrackingItem,
} from '../academic-tracking.types.js';
import {
  TrackingConsolidatedDao,
  type TrackingConsolidatedFilter,
} from './tracking-consolidated.dao.js';
import {
  decimalToNumber,
  fromViewCutoffRow,
  fromViewEnglishRow,
  fromViewRecordRow,
  type ConsolidatedCutoffRow,
  type ConsolidatedEnglishRow,
  type ConsolidatedViewRow,
} from './tracking-row.js';
import { assertTrackingViewsExist } from './tracking-views.js';

interface ComponentMetaRow {
  id: string;
  versionId: string;
  position: number;
  name: string;
  weightPct: { toNumber(): number } | null;
  required: boolean;
}

/** Reads the consolidated views of `public` (`v_tracking_records`, etc.). */
@Injectable()
export class PrismaTrackingConsolidatedDao extends TrackingConsolidatedDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findConsolidated(
    filter: TrackingConsolidatedFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<ConsolidatedTrackingItem>> {
    await assertTrackingViewsExist(this.prisma);

    const from = Prisma.sql`
      FROM public.v_tracking_records tr
      JOIN public.v_beneficiaries b ON b.id = tr.beneficiary_id
      JOIN public.academic_periods ap ON ap.id = tr.period_id
      JOIN public.programs p ON p.id = tr.program_id
    `;
    const where = buildConsolidatedWhere(filter);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<ConsolidatedViewRow[]>(Prisma.sql`
        SELECT tr.*,
               b.full_name AS beneficiary_name,
               b.document_number,
               ap.code AS period_code,
               p.name AS program_name
          ${from}
          ${where}
         ORDER BY ap.start_date DESC, b.full_name ASC, tr.id ASC
         LIMIT ${limit} OFFSET ${(page - 1) * limit}`),
      this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count
          ${from}
          ${where}`),
    ]);

    if (rows.length === 0) {
      return { data: [], total: Number(totals[0]?.count ?? 0) };
    }

    const data = await this.enrichConsolidatedRows(rows);
    return { data, total: Number(totals[0]?.count ?? 0) };
  }

  private async enrichConsolidatedRows(
    rows: ConsolidatedViewRow[],
  ): Promise<ConsolidatedTrackingItem[]> {
    const recordIds = rows.map((row) => row.id);
    const versionIds = [...new Set(rows.map((row) => row.version_id))];

    const [cutoffRows, englishRows, componentRows] = await Promise.all([
      this.prisma.$queryRaw<ConsolidatedCutoffRow[]>(Prisma.sql`
        SELECT * FROM public.v_cutoff_grades
         WHERE tracking_record_id IN (${Prisma.join(recordIds)})`),
      this.prisma.$queryRaw<ConsolidatedEnglishRow[]>(Prisma.sql`
        SELECT * FROM public.v_english_records
         WHERE tracking_record_id IN (${Prisma.join(recordIds)})`),
      this.prisma.gradingModelComponent.findMany({
        where: { versionId: { in: versionIds } },
        orderBy: [{ position: 'asc' }],
      }),
    ]);

    const cutoffsByRecord = groupBy(
      cutoffRows.map(fromViewCutoffRow),
      (item) => item.trackingRecordId,
    );
    const englishByRecord = new Map(
      englishRows.map((row) => [
        row.tracking_record_id,
        fromViewEnglishRow(row),
      ]),
    );
    const componentsByVersion = groupBy(
      componentRows.map(toComponentMeta),
      (item) => item.versionId,
    );

    return rows.map((row) => {
      const components = (componentsByVersion.get(row.version_id) ?? []).map(
        ({ versionId: _ignored, ...rest }) => rest,
      );
      const positionById = new Map(
        components.map((component) => [component.id, component.position]),
      );
      const cutoffs = [...(cutoffsByRecord.get(row.id) ?? [])].sort(
        (a, b) =>
          (positionById.get(a.componentId) ?? 0) -
          (positionById.get(b.componentId) ?? 0),
      );
      return {
        record: fromViewRecordRow(row),
        beneficiaryName: row.beneficiary_name,
        documentNumber: row.document_number,
        periodCode: row.period_code,
        programName: row.program_name,
        components,
        cutoffGrades: cutoffs,
        englishRecord: englishByRecord.get(row.id) ?? null,
      };
    });
  }
}

function toComponentMeta(row: ComponentMetaRow) {
  return {
    id: row.id,
    versionId: row.versionId,
    position: row.position,
    name: row.name,
    weightPct: decimalToNumber(row.weightPct),
    required: row.required,
  };
}

function buildConsolidatedWhere(
  filter: TrackingConsolidatedFilter,
): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (filter.iesId !== undefined) {
    conditions.push(Prisma.sql`tr.ies_id = ${filter.iesId}`);
  }
  if (filter.periodId !== undefined) {
    conditions.push(Prisma.sql`tr.period_id = ${filter.periodId}`);
  }
  if (filter.programId !== undefined) {
    conditions.push(Prisma.sql`tr.program_id = ${filter.programId}`);
  }
  if (filter.beneficiaryId !== undefined) {
    conditions.push(Prisma.sql`tr.beneficiary_id = ${filter.beneficiaryId}`);
  }
  if (filter.status !== undefined) {
    conditions.push(Prisma.sql`tr.status = ${filter.status}`);
  }
  if (filter.academicStatus === ACADEMIC_STATUS_IN_PROGRESS) {
    conditions.push(Prisma.sql`tr.academic_status IS NULL`);
  } else if (filter.academicStatus !== undefined) {
    conditions.push(Prisma.sql`tr.academic_status = ${filter.academicStatus}`);
  }
  if (filter.search !== undefined) {
    const pattern = `%${filter.search.replace(/[\\%_]/g, '\\$&')}%`;
    conditions.push(
      Prisma.sql`(b.full_name ILIKE ${pattern} OR b.document_number ILIKE ${pattern})`,
    );
  }
  return conditions.length > 0
    ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
    : Prisma.sql``;
}

function groupBy<T, K>(
  items: readonly T[],
  keyOf: (item: T) => K,
): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = map.get(key) ?? [];
    group.push(item);
    map.set(key, group);
  }
  return map;
}
