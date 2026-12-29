import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import {
  CondonationPlanStatus as Status,
  PlanReviewDecision,
  Role,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { CondonationPlanDetail } from '../condonation-plans.types.js';
import {
  CondonationPlanDao,
  type IesTransaction,
  type PlanStatusChange,
} from '../dao/condonation-plan.dao.js';
import { PlanVersionDao } from '../dao/plan-version.dao.js';
import type { AnnulPlanDto } from '../dto/closure.dto.js';
import type { EvaluatePlanDto } from '../dto/evaluate-plan.dto.js';
import type {
  ReturnPlanDto,
  SubmitCorrectionDto,
} from '../dto/return-plan.dto.js';
import type { ReviewPlanDto } from '../dto/review-plan.dto.js';
import {
  assertNoOverlappingPlan,
  planContentOf,
} from '../rules/plan-content.rules.js';
import {
  assertPlanTransition,
  TRAFFIC_LIGHT_BY_RESULT,
} from '../rules/plan-status.rules.js';
import { PLAN_AUDIT_ENTITY } from './condonation-plans.service.js';
import { PlanAccessService } from './plan-access.service.js';

/** What a status change writes to the audit log besides the statuses. */
interface AuditedTransition {
  plan: CondonationPlanDetail;
  change: PlanStatusChange;
  reason?: string | null;
}

/**
 * Status flow of the condonation plan (functional design F9): sending to
 * review, the Secretariat decision, the activity report and its evaluation.
 * Every transition is checked against the F9 order and audited.
 */
@Injectable()
export class PlanWorkflowService {
  constructor(
    private readonly plans: CondonationPlanDao,
    private readonly versions: PlanVersionDao,
    private readonly access: PlanAccessService,
    private readonly audit: AuditLogger,
  ) {}

  /**
   * DRAFT, or a rejected plan, to IN_REVIEW. Locks the plan and freezes its content as
   * a new version; a plan sent again after a rejection gets the next number.
   */
  submit(id: string, user: AuthUser): Promise<CondonationPlanDetail> {
    return this.access.withLockedPlan(id, user, async (plan, at) => {
      assertPlanTransition(plan.status, Status.IN_REVIEW);
      const otherPlans = await this.plans.findByBeneficiary(
        plan.beneficiaryId,
        at,
      );
      assertNoOverlappingPlan(plan, otherPlans);

      const version =
        plan.status === Status.DRAFT ? plan.version : plan.version + 1;
      // The notes between the operator and the student stay between them.
      const cleared =
        plan.status === Status.RETURNED || plan.status === Status.CORRECTED;
      const change = {
        from: plan.status,
        to: Status.IN_REVIEW,
        version,
        ...(cleared && { reviewNotes: null }),
      };
      const updated = await this.transition({ plan, change }, user, at);
      await this.versions.create(
        {
          planId: plan.id,
          version,
          content: planContentOf(plan),
          submittedById: user.id,
        },
        at.tx,
      );
      return updated;
    });
  }

  /**
   * IN_REVIEW to APPROVED or REJECTED (F9 step 4). A rejection needs
   * observations and reopens the plan for the operator; the outcome is also
   * written on the version that was reviewed.
   */
  review(
    id: string,
    { decision, observations }: ReviewPlanDto,
    user: AuthUser,
  ): Promise<CondonationPlanDetail> {
    return this.access.withLockedPlan(id, user, async (plan, at) => {
      const change = reviewChange(plan, decision, observations, user);
      const updated = await this.transition(
        { plan, change, reason: observations },
        user,
        at,
      );
      await this.versions.recordOutcome(
        plan.id,
        plan.version,
        { status: change.to, comment: observations ?? null },
        at.tx,
      );
      return updated;
    });
  }

  /**
   * REJECTED or CORRECTED to RETURNED: the operator tells the student what to
   * correct. The comment of the Secretariat stays in the reviewed version.
   */
  returnToStudent(
    id: string,
    { observations }: ReturnPlanDto,
    user: AuthUser,
  ): Promise<CondonationPlanDetail> {
    return this.access.withLockedPlan(id, user, (plan, at) =>
      this.moveWithNotes(
        { plan, to: Status.RETURNED, notes: observations },
        user,
        at,
      ),
    );
  }

  /** RETURNED to CORRECTED: the student answers and the operator checks it. */
  async submitCorrection(
    id: string,
    { observations }: SubmitCorrectionDto,
    user: AuthUser,
  ): Promise<CondonationPlanDetail> {
    if (user.role !== Role.STUDENT)
      throw new ForbiddenException(
        'Only the student of the plan can submit its correction.',
      );
    return this.access.withLockedPlan(id, user, (plan, at) => {
      // It does not name the status, so a rejection stays hidden.
      if (plan.status !== Status.RETURNED)
        throw new ConflictException(
          'The condonation plan is not waiting for a correction.',
        );
      return this.moveWithNotes(
        { plan, to: Status.CORRECTED, notes: observations },
        user,
        at,
      );
    });
  }

  /** IN_PROGRESS to REPORT_SUBMITTED (F9 step 7): no more activities. */
  submitReport(id: string, user: AuthUser): Promise<CondonationPlanDetail> {
    return this.access.withLockedPlan(id, user, (plan, at) =>
      this.transition(
        { plan, change: { from: plan.status, to: Status.REPORT_SUBMITTED } },
        user,
        at,
      ),
    );
  }

  /** REPORT_SUBMITTED to a final result, with its semaphore (F9 step 8). */
  evaluate(
    id: string,
    { result, observations }: EvaluatePlanDto,
    user: AuthUser,
  ): Promise<CondonationPlanDetail> {
    return this.access.withLockedPlan(id, user, (plan, at) =>
      this.transition(
        {
          plan,
          change: {
            from: plan.status,
            to: result,
            trafficLight: TRAFFIC_LIGHT_BY_RESULT[result],
            reviewNotes: observations ?? null,
          },
          reason: observations,
        },
        user,
        at,
      ),
    );
  }

  /**
   * Any plan that did not complete to ANNULLED, with a reason. An annulled
   * plan stops blocking the closure of the beneficiary and keeps no semaphore.
   */
  async annul(
    id: string,
    { reason }: AnnulPlanDto,
    user: AuthUser,
  ): Promise<CondonationPlanDetail> {
    if (user.role !== Role.ADMIN && user.role !== Role.SUPERVISOR)
      throw new ForbiddenException(
        'Only administrators and supervisors can annul a plan.',
      );
    return this.access.withLockedPlan(id, user, (plan, at) =>
      this.transition(
        {
          plan,
          change: {
            from: plan.status,
            to: Status.ANNULLED,
            trafficLight: null,
            reviewNotes: reason,
          },
          reason,
        },
        user,
        at,
      ),
    );
  }

  /** A change of status whose notes replace the ones of the previous step. */
  private moveWithNotes(
    {
      plan,
      to,
      notes,
    }: {
      plan: CondonationPlanDetail;
      to: Status;
      notes: string;
    },
    user: AuthUser,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail> {
    return this.transition(
      {
        plan,
        change: { from: plan.status, to, reviewNotes: notes },
        reason: notes,
      },
      user,
      at,
    );
  }

  /** Checks the F9 order, saves the change and audits it in one go. */
  private async transition(
    { plan, change, reason }: AuditedTransition,
    user: AuthUser,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail> {
    assertPlanTransition(change.from, change.to);
    const updated = await this.access.changeStatus(plan.id, change, at);

    const { from, to, ...columns } = change;
    await this.audit.record(
      {
        userId: user.id,
        action: 'STATUS_CHANGE',
        entity: PLAN_AUDIT_ENTITY,
        entityId: plan.id,
        studentId: plan.beneficiaryId,
        iesId: at.iesId,
        oldValue: { status: from },
        newValue: { status: to, ...columns },
        reason: reason ?? null,
      },
      at.tx,
    );
    return updated;
  }
}

function reviewChange(
  plan: CondonationPlanDetail,
  decision: PlanReviewDecision,
  observations: string | undefined,
  user: AuthUser,
): PlanStatusChange {
  if (decision === PlanReviewDecision.REJECT) {
    // The schema checks it too; the rule must hold for any caller.
    if (!observations?.trim()) {
      throw new BadRequestException('A rejection requires observations.');
    }
    return {
      from: plan.status,
      to: Status.REJECTED,
      reviewNotes: observations,
      rejectionCount: plan.rejectionCount + 1,
    };
  }
  return {
    from: plan.status,
    to: Status.APPROVED,
    reviewNotes: observations ?? null,
    approvedById: user.id,
    approvedAt: new Date(),
  };
}
