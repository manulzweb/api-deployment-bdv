import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { GradingModelType, PeriodStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { conflictOnDuplicate } from '../../../database/unique-conflict.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { AcademicPeriod, DateWindow } from '../academic-periods.types.js';
import {
  AcademicPeriodDao,
  type NewPeriod,
  type PeriodFilter,
} from './academic-period.dao.js';
import { dateWindowsSchema } from './stored-date-windows.schema.js';

const duplicateCode = (code?: string) =>
  `An academic period with code "${code}" already exists.`;

/** Academic periods stored in PostgreSQL. */
@Injectable()
export class PrismaAcademicPeriodDao extends AcademicPeriodDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async hasCalendarTargets(
    modelIds: string[],
    iesIds: string[],
    tx: Transaction,
  ) {
    const client = transactionClient(this.prisma, tx);
    const modelCount = await client.gradingModel.count({
      where: {
        id: { in: modelIds },
        modelType: GradingModelType.CUTOFFS,
      },
    });
    if (modelCount !== modelIds.length) return false;
    if (!iesIds.length) return true;
    const iesCount = await client.ies.count({ where: { id: { in: iesIds } } });
    return iesCount === iesIds.length;
  }

  async lockForClosure(id: string, tx: Transaction): Promise<void> {
    await transactionClient(this.prisma, tx).$queryRaw`
      SELECT id FROM public.academic_periods WHERE id = ${id} FOR NO KEY UPDATE`;
  }

  async calendarModels(iesIds: string[], startDate: Date) {
    const rows = await this.prisma.iesGradingModel.findMany({
      where: {
        iesId: { in: iesIds },
        fromPeriod: { startDate: { lte: startDate } },
        OR: [
          { toPeriodId: null },
          { toPeriod: { startDate: { gt: startDate } } },
        ],
      },
      select: {
        iesId: true,
        version: {
          select: {
            gradingModelId: true,
            _count: { select: { components: true } },
          },
        },
      },
    });
    return rows.map(({ iesId, version }) => ({
      iesId,
      modelId: version.gradingModelId,
      cutoffs: version._count.components,
    }));
  }

  async create(data: NewPeriod, tx?: Transaction): Promise<AcademicPeriod> {
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).academicPeriod.create({
        data: toCreateColumns(data),
      }),
      duplicateCode(data.code),
    );
    return toPeriod(row);
  }

  async findById(id: string, tx?: Transaction): Promise<AcademicPeriod | null> {
    const row = await transactionClient(
      this.prisma,
      tx,
    ).academicPeriod.findUnique({ where: { id } });
    return row ? toPeriod(row) : null;
  }

  async findByCode(
    code: string,
    tx?: Transaction,
  ): Promise<AcademicPeriod | null> {
    const row = await transactionClient(
      this.prisma,
      tx,
    ).academicPeriod.findFirst({
      where: { code: { equals: code, mode: 'insensitive' } },
    });
    return row ? toPeriod(row) : null;
  }

  async findAll(
    { status, search }: PeriodFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<AcademicPeriod>> {
    const where: Prisma.AcademicPeriodWhereInput = {
      status,
      ...(search && { code: { contains: search, mode: 'insensitive' } }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.academicPeriod.findMany({
        where,
        orderBy: [{ startDate: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.academicPeriod.count({ where }),
    ]);
    return { data: rows.map(toPeriod), total };
  }

  async answeredSelfReportWindows(periodId: string, tx: Transaction) {
    const client = transactionClient(this.prisma, tx);
    // The view only exists once some IES has its schema.
    const [view] = await client.$queryRaw<
      { exists: boolean }[]
    >`SELECT to_regclass('public.v_self_reports') IS NOT NULL AS exists`;
    if (!view?.exists) return [];
    const rows = await client.$queryRaw<
      { name: string }[]
    >`SELECT DISTINCT window_name AS name FROM public.v_self_reports
      WHERE period_id = ${periodId}`;
    return rows.map(({ name }) => name);
  }

  async update(
    id: string,
    changes: Partial<NewPeriod>,
    tx?: Transaction,
  ): Promise<AcademicPeriod> {
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).academicPeriod.update({
        where: { id },
        data: toColumns(changes),
      }),
      duplicateCode(changes.code),
    );
    return toPeriod(row);
  }
}

function toColumns(data: Partial<NewPeriod>): Prisma.AcademicPeriodUpdateInput {
  const { gradeCutoffWindows, selfReportWindows, ...rest } = data;
  return {
    ...rest,
    ...(gradeCutoffWindows !== undefined && {
      gradeCutoffWindows: toStoredWindows(gradeCutoffWindows),
    }),
    ...(selfReportWindows !== undefined && {
      selfReportWindows: toStoredWindows(selfReportWindows),
    }),
  };
}

function toCreateColumns(
  data: NewPeriod,
): Prisma.AcademicPeriodUncheckedCreateInput {
  return {
    ...data,
    gradeCutoffWindows: toStoredWindows(data.gradeCutoffWindows),
    selfReportWindows: toStoredWindows(data.selfReportWindows),
  };
}

function toStoredWindows(windows: DateWindow[]): Prisma.InputJsonArray {
  return windows.map(({ startDate, endDate, ...metadata }) => ({
    ...metadata,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
  }));
}

/** Maps and validates the JSON date windows returned by Prisma. */
export function toPeriod(
  row: Prisma.AcademicPeriodGetPayload<object>,
): AcademicPeriod {
  return {
    id: row.id,
    code: row.code,
    startDate: row.startDate,
    endDate: row.endDate,
    gradeDeadline: row.gradeDeadline,
    gradeCutoffWindows: dateWindowsSchema.parse(row.gradeCutoffWindows),
    selfReportWindows: dateWindowsSchema.parse(row.selfReportWindows),
    status: PeriodStatus[row.status],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
