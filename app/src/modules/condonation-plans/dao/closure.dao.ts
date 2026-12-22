import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma-tenant/client.js';
import type { IesTransaction } from './condonation-plan.dao.js';
import type { CondonationPlanDetail } from '../condonation-plans.types.js';
import { todayColombiaCalendarDate } from '../../../common/utils/local-calendar-date.js';
import { toDateColumn } from './calendar-date.js';

/** What the closing record keeps of the plan at the moment of closing. */
export interface ClosureSummary {
  completedHours: number;
  committedHours: number;
  acceptedEvidences: number;
}

/**
 * The closing record (acta) lives in `condonation_closures`. Closing keeps the
 * beneficiary GRADUATED and changes the cause from GRADUATION to CONDONATION;
 * reopening stamps the record and returns the cause to GRADUATION. Both are
 * compare-and-set on the cause, and each writes a status-history row.
 */
@Injectable()
export class ClosureDao {
  /** The record that is still open for the plan; null when none. */
  async find(plan: CondonationPlanDetail, at: IesTransaction) {
    const client = at.tx as Prisma.TransactionClient;
    const row = await client.condonationClosure.findFirst({
      where: { planId: plan.id, reopenedAt: null },
      orderBy: { closedAt: 'desc' },
    });
    if (!row) return null;
    return {
      planId: plan.id,
      beneficiaryId: row.beneficiaryId,
      periodId: plan.periodId,
      approvedById: row.closedById,
      issuedAt: row.closedAt.toISOString(),
      reason: row.reason,
      completedHours: row.completedHours.toNumber(),
      committedHours: row.committedHours.toNumber(),
      acceptedEvidences: row.acceptedEvidences,
      status: 'GRADUATED' as const,
      cause: 'CONDONATION' as const,
    };
  }
  /** Null when the beneficiary is no longer a graduate awaiting condonation. */
  async issue(
    plan: CondonationPlanDetail,
    reason: string,
    userId: string,
    summary: ClosureSummary,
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
    await client.condonationClosure.create({
      data: {
        planId: plan.id,
        beneficiaryId: plan.beneficiaryId,
        closedById: userId,
        reason,
        ...summary,
      },
    });
    await client.beneficiaryStatusHistory.create({
      data: {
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
  /** Null when the plan has no open record or another request reopened it. */
  async reopen(
    plan: CondonationPlanDetail,
    reason: string,
    userId: string,
    at: IesTransaction,
  ) {
    const client = at.tx as Prisma.TransactionClient;
    const open = await client.condonationClosure.findFirst({
      where: { planId: plan.id, reopenedAt: null },
    });
    if (!open) return null;
    const reopenedAt = new Date();
    const stamped = await client.condonationClosure.updateMany({
      where: { id: open.id, reopenedAt: null },
      data: { reopenedAt, reopenedById: userId, reopenReason: reason },
    });
    const updated = await client.beneficiary.updateMany({
      where: {
        id: plan.beneficiaryId,
        status: 'GRADUATED',
        statusCause: 'CONDONATION',
      },
      data: { statusCause: 'GRADUATION' },
    });
    // Both guards must hold; the caller's transaction rolls back otherwise.
    if (!stamped.count || !updated.count) return null;
    await client.beneficiaryStatusHistory.create({
      data: {
        beneficiaryId: plan.beneficiaryId,
        previousStatus: 'GRADUATED',
        newStatus: 'GRADUATED',
        cause: 'GRADUATION',
        changedById: userId,
        reason,
        effectiveDate: toDateColumn(todayColombiaCalendarDate()),
      },
    });
    return {
      planId: plan.id,
      beneficiaryId: plan.beneficiaryId,
      reopenedById: userId,
      reopenedAt: reopenedAt.toISOString(),
      reason,
      status: 'GRADUATED' as const,
      cause: 'GRADUATION' as const,
    };
  }
}
