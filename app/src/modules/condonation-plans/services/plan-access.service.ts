import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import { ScopeService } from '../../auth/index.js';
import type { CondonationPlanDetail } from '../condonation-plans.types.js';
import {
  CondonationPlanDao,
  StalePlanStatusError,
  type IesTransaction,
  type PlanStatusChange,
} from '../dao/condonation-plan.dao.js';

/**
 * Opens a plan for one operation: finds its IES, reads it inside the
 * transaction of that IES and checks the user's scope. A plan that does not
 * exist or is outside the scope answers the same 404.
 */
@Injectable()
export class PlanAccessService {
  constructor(
    private readonly plans: CondonationPlanDao,
    private readonly transactions: TenantTransactionRunner,
    private readonly scope: ScopeService,
  ) {}

  /** Runs `work` in the IES transaction of a plan the user may reach. */
  async withPlan<T>(
    planId: string,
    user: AuthUser,
    work: (plan: CondonationPlanDetail, at: IesTransaction) => Promise<T>,
  ): Promise<T> {
    const iesId = await this.plans.findIesIdOfPlan(planId);
    if (!iesId) throw planNotFound(planId);

    return this.transactions.run(iesId, async (tx) => {
      const at = { iesId, tx };
      const plan = await this.plans.findById(planId, at);
      if (!plan) throw planNotFound(planId);

      // A student reaches only its own plans; an operator, those of its IES.
      await this.scope.assertStudentAccess(user, {
        id: plan.beneficiaryId,
        iesId,
      });
      return work(plan, at);
    });
  }

  /**
   * The same for an operation that changes the plan. It holds the lock of the
   * beneficiary, which every writer of its plans, evidences and closure takes
   * first, and hands over the plan as it is once the lock is granted: the
   * status and the content it checks cannot change before the commit.
   */
  withLockedPlan<T>(
    planId: string,
    user: AuthUser,
    work: (plan: CondonationPlanDetail, at: IesTransaction) => Promise<T>,
  ): Promise<T> {
    return this.withPlan(planId, user, async ({ beneficiaryId }, at) => {
      await this.plans.lockBeneficiary(beneficiaryId, at);
      const plan = await this.plans.findById(planId, at);
      if (!plan) throw planNotFound(planId);
      return work(plan, at);
    });
  }

  /** Saves a status change; one made meanwhile by another request is a 409. */
  async changeStatus(
    planId: string,
    change: PlanStatusChange,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail> {
    try {
      return await this.plans.changeStatus(planId, change, at);
    } catch (error) {
      if (error instanceof StalePlanStatusError) {
        throw new ConflictException(
          'The condonation plan status changed meanwhile; read it again and retry.',
        );
      }
      throw error;
    }
  }
}

function planNotFound(planId: string): NotFoundException {
  return new NotFoundException(`Condonation plan "${planId}" does not exist.`);
}
