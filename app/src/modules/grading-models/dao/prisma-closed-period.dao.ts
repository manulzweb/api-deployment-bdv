import { Injectable } from '@nestjs/common';
import { PeriodStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import { ClosedPeriodDao, type ClosedPeriod } from './closed-period.dao.js';

/** Reads `academic_periods` and `period_ies_configs`, written by HU-05. */
@Injectable()
export class PrismaClosedPeriodDao extends ClosedPeriodDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findStartingFrom(
    { iesId, from }: { iesId: string; from: Date },
    tx?: Transaction,
  ): Promise<ClosedPeriod[]> {
    return transactionClient(this.prisma, tx).academicPeriod.findMany({
      where: {
        startDate: { gte: from },
        OR: [
          { status: PeriodStatus.CLOSED },
          { iesConfigs: { some: { iesId, closed: true } } },
        ],
      },
      select: { id: true, code: true },
      orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
    });
  }
}
