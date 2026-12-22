import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma-tenant/client.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { Promotion } from '../promotions.types.js';

/** Use the promotion key for the task and alert to make the link unique per tenant. */
export async function openImprovementPlan(
  client: Prisma.TransactionClient,
  promotion: Pick<
    Promotion,
    'id' | 'beneficiaryId' | 'registeredById' | 'previousSemester'
  >,
) {
  const { id, beneficiaryId, registeredById, previousSemester } = promotion;
  await client.alert.create({
    data: {
      id,
      beneficiaryId,
      alertType: 'NOT_PROMOTED',
      reason: 'Semester progression requirements were not met.',
    },
  });
  await client.task.create({
    data: {
      id,
      beneficiaryId,
      alertId: id,
      taskType: 'IMPROVEMENT_PLAN',
      description: `Review the unmet requirements for semester ${previousSemester}, agree on corrective actions with the student and reassess progress before the next promotion.`,
      assigneeId: registeredById,
      createdById: registeredById,
    },
  });
}

@Injectable()
export class ImprovementDao {
  find(id: string, beneficiaryId: string, tx: Transaction) {
    return (tx as Prisma.TransactionClient).task.findFirst({
      where: { id, beneficiaryId, alertId: id, taskType: 'IMPROVEMENT_PLAN' },
      select: {
        id: true,
        beneficiaryId: true,
        status: true,
        description: true,
        assigneeId: true,
        alertId: true,
      },
    });
  }
}
