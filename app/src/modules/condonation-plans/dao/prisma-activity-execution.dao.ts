import { Injectable } from '@nestjs/common';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { Prisma as TenantPrisma } from '../../../generated/prisma-tenant/client.js';
import type { ActivityExecution } from '../condonation-plans.types.js';
import {
  ActivityExecutionDao,
  type NewActivityExecution,
} from './activity-execution.dao.js';
import { fromDateColumn, toDateColumn } from './calendar-date.js';

type TenantClient = TenantPrisma.TransactionClient;

const WITH_PLAN = {
  planActivity: { select: { planId: true } },
} satisfies TenantPrisma.ActivityExecutionInclude;

type StoredExecution = TenantPrisma.ActivityExecutionGetPayload<{
  include: typeof WITH_PLAN;
}>;

/** Executions in the schema of the IES of the transaction. */
@Injectable()
export class PrismaActivityExecutionDao extends ActivityExecutionDao {
  async create(
    data: NewActivityExecution,
    tx: Transaction,
  ): Promise<ActivityExecution> {
    const row = await (tx as TenantClient).activityExecution.create({
      data: {
        planActivityId: data.planActivityId,
        executedOn: toDateColumn(data.executedOn),
        hours: data.hours,
        description: data.description,
      },
      include: WITH_PLAN,
    });
    return toExecution(row);
  }

  async findById(
    id: string,
    tx: Transaction,
  ): Promise<ActivityExecution | null> {
    const row = await (tx as TenantClient).activityExecution.findUnique({
      where: { id },
      include: WITH_PLAN,
    });
    return row ? toExecution(row) : null;
  }

  async sumHoursOfPlan(planId: string, tx: Transaction): Promise<number> {
    const { _sum } = await (tx as TenantClient).activityExecution.aggregate({
      where: { planActivity: { planId } },
      _sum: { hours: true },
    });
    return _sum.hours?.toNumber() ?? 0;
  }
}

function toExecution(row: StoredExecution): ActivityExecution {
  return {
    id: row.id,
    planId: row.planActivity.planId,
    planActivityId: row.planActivityId,
    executedOn: fromDateColumn(row.executedOn),
    hours: row.hours.toNumber(),
    // Rows recorded before HU-15 may lack it.
    description: row.description ?? '',
    createdAt: row.createdAt,
  };
}
