import { Injectable } from '@nestjs/common';
import type { PeriodStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { conflictOnDuplicate } from '../../../database/unique-conflict.js';
import type {
  AcademicPeriod as PeriodRow,
  Prisma,
} from '../../../generated/prisma/client.js';
import type { AcademicPeriod, DateWindow } from '../academic-periods.types.js';
import type { PeriodQueryDto } from '../dto/period-query.dto.js';
import {
  AcademicPeriodsRepository,
  type NewPeriod,
} from './academic-periods.repository.js';

/** Window as stored in the JSON columns, with ISO dates. */
interface StoredWindow extends Omit<DateWindow, 'startDate' | 'endDate'> {
  startDate: string;
  endDate: string;
}

/** Periods stored in the `academic_periods` table. */
@Injectable()
export class PrismaAcademicPeriodsRepository extends AcademicPeriodsRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async create(data: NewPeriod, tx?: Transaction): Promise<AcademicPeriod> {
    const row = await conflictOnDuplicate(
      transactionClient(this.prisma, tx).academicPeriod.create({
        data: toColumns(data) as Prisma.AcademicPeriodCreateInput,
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
    return row && toPeriod(row);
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
    return row && toPeriod(row);
  }

  async findAll({ status, search }: PeriodQueryDto): Promise<AcademicPeriod[]> {
    const rows = await this.prisma.academicPeriod.findMany({
      where: {
        status,
        ...(search && { code: { contains: search, mode: 'insensitive' } }),
      },
      orderBy: { startDate: 'desc' },
    });
    return rows.map(toPeriod);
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

function duplicateCode(code?: string): string {
  return `An academic period with code "${code}" already exists.`;
}

function toColumns({
  gradeCutoffWindows,
  selfReportWindows,
  ...data
}: Partial<NewPeriod>): Prisma.AcademicPeriodUpdateInput {
  return {
    ...data,
    gradeCutoffWindows:
      gradeCutoffWindows && toStoredWindows(gradeCutoffWindows),
    selfReportWindows: selfReportWindows && toStoredWindows(selfReportWindows),
  };
}

function toStoredWindows(windows: DateWindow[]): Prisma.InputJsonArray {
  return windows.map(({ startDate, endDate, ...label }) => ({
    ...label,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
  }));
}

function toWindows(value: Prisma.JsonValue): DateWindow[] {
  return (value as unknown as StoredWindow[]).map(
    ({ startDate, endDate, ...label }) => ({
      ...label,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
    }),
  );
}

function toPeriod(row: PeriodRow): AcademicPeriod {
  return {
    ...row,
    status: row.status as PeriodStatus,
    gradeCutoffWindows: toWindows(row.gradeCutoffWindows),
    selfReportWindows: toWindows(row.selfReportWindows),
  };
}
