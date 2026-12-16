import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import type { PeriodIesConfig } from '../academic-periods.types.js';
import {
  PeriodIesConfigDao,
  type PeriodIesChanges,
  type PeriodIesFilter,
  type PeriodIesKey,
} from './period-ies-config.dao.js';

/** Per-IES period settings stored in PostgreSQL. */
@Injectable()
export class PrismaPeriodIesConfigDao extends PeriodIesConfigDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  find(key: PeriodIesKey, tx?: Transaction): Promise<PeriodIesConfig | null> {
    return transactionClient(this.prisma, tx).periodIesConfig.findUnique({
      where: { periodId_iesId: key },
    });
  }

  async findByPeriod(
    { periodId, iesId, pendingClosure }: PeriodIesFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<PeriodIesConfig>> {
    const where: Prisma.PeriodIesConfigWhereInput = {
      periodId,
      iesId,
      ...(pendingClosure !== undefined && pendingFilter(pendingClosure)),
    };
    const [data, total] = await Promise.all([
      this.prisma.periodIesConfig.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.periodIesConfig.count({ where }),
    ]);
    return { data, total };
  }

  upsert(
    key: PeriodIesKey,
    changes: PeriodIesChanges,
    tx?: Transaction,
  ): Promise<PeriodIesConfig> {
    return transactionClient(this.prisma, tx).periodIesConfig.upsert({
      where: { periodId_iesId: key },
      create: { ...key, ...changes },
      update: changes,
    });
  }
}

/** A pending request was made and the IES is not closed yet. */
function pendingFilter(pending: boolean): Prisma.PeriodIesConfigWhereInput {
  const isPending = { closureRequestedAt: { not: null }, closed: false };
  return pending ? isPending : { NOT: isPending };
}
