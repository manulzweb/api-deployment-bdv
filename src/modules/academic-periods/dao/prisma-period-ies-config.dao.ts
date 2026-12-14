import { Injectable } from '@nestjs/common';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { transactionClient } from '../../../database/transaction-client.js';
import type { PeriodIesConfig } from '../academic-periods.types.js';
import {
  PeriodIesConfigDao,
  type PeriodIesChanges,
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
