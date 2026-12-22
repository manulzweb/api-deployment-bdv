import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma-tenant/client.js';
import type { IesTransaction } from './condonation-plan.dao.js';
import type { CondonationPlanDetail } from '../condonation-plans.types.js';
import { todayColombiaCalendarDate } from '../../../common/utils/local-calendar-date.js';
import { toDateColumn } from './calendar-date.js';

/**
 * A unique, durable status-history entry is the source of the closing record.
 * Closing keeps the beneficiary GRADUATED and changes the cause from
 * GRADUATION to CONDONATION.
 */
@Injectable()
export class ClosureDao {
  async find(plan: CondonationPlanDetail, at: IesTransaction) {
    const client = at.tx as Prisma.TransactionClient;
    const row = await client.beneficiaryStatusHistory.findFirst({
      where: {
        id: plan.id,
        beneficiaryId: plan.beneficiaryId,
        previousStatus: 'GRADUATED',
        newStatus: 'GRADUATED',
        cause: 'CONDONATION',
      },
    });
    if (!row) return null;
    return {
      planId: plan.id,
      beneficiaryId: row.beneficiaryId,
      periodId: plan.periodId,
      approvedById: row.changedById,
      issuedAt: row.createdAt.toISOString(),
      reason: row.reason,
      status: 'GRADUATED' as const,
      cause: 'CONDONATION' as const,
    };
  }
  async issue(
    plan: CondonationPlanDetail,
    reason: string,
    userId: string,
    at: IesTransaction,
  ) {
    const client = at.tx as Prisma.TransactionClient;
    const updated = await client.beneficiary.updateMany({
      where: {
        id: plan.beneficiaryId,
        status: 'GRADUATED',
        statusCause: 'GRADUATION',
      },
      data: { statusCause: 'CONDONATION' },
    });
    if (!updated.count) return null;
    await client.beneficiaryStatusHistory.create({
      data: {
        id: plan.id,
        beneficiaryId: plan.beneficiaryId,
        previousStatus: 'GRADUATED',
        newStatus: 'GRADUATED',
        cause: 'CONDONATION',
        changedById: userId,
        reason,
        effectiveDate: toDateColumn(todayColombiaCalendarDate()),
      },
    });
    return this.find(plan, at);
  }
}
