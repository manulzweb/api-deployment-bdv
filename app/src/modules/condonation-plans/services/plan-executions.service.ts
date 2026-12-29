import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import {
  CondonationPlanStatus as Status,
  Role,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type {
  CondonationPlanDetail,
  ExecutionRecord,
} from '../condonation-plans.types.js';
import { ActivityExecutionDao } from '../dao/activity-execution.dao.js';
import type { IesTransaction } from '../dao/condonation-plan.dao.js';
import type { RecordExecutionDto } from '../dto/record-execution.dto.js';
import { planProgress } from '../rules/plan-progress.rules.js';
import { assertPlanInExecution } from '../rules/plan-status.rules.js';
import { PLAN_AUDIT_ENTITY } from './condonation-plans.service.js';
import { PlanAccessService } from './plan-access.service.js';

const EXECUTION_AUDIT_ENTITY = 'activity_execution';

/**
 * Activities carried out during the plan (F9 step 6). The first one moves an
 * APPROVED plan to IN_PROGRESS; each one recomputes the executed hours.
 */
@Injectable()
export class PlanExecutionsService {
  constructor(
    private readonly executions: ActivityExecutionDao,
    private readonly access: PlanAccessService,
    private readonly audit: AuditLogger,
  ) {}

  /** Records an execution and returns the plan progress after it. */
  record(
    planId: string,
    dto: RecordExecutionDto,
    user: AuthUser,
  ): Promise<ExecutionRecord> {
    return this.access.withLockedPlan(planId, user, async (plan, at) => {
      assertPlanInExecution(plan.status, user.role === Role.STUDENT);
      assertCommittedActivity(plan, dto.planActivityId);

      const execution = await this.executions.create(dto, at.tx);
      await this.audit.record(
        {
          userId: user.id,
          action: 'CREATE',
          entity: EXECUTION_AUDIT_ENTITY,
          entityId: execution.id,
          studentId: plan.beneficiaryId,
          iesId: at.iesId,
          newValue: { planId: plan.id, ...dto },
        },
        at.tx,
      );
      if (plan.status === Status.APPROVED) {
        await this.startExecution(plan, user, at);
      }

      const completedHours = await this.executions.sumHoursOfPlan(
        plan.id,
        at.tx,
      );
      return {
        execution,
        progress: planProgress(completedHours, plan.intensityHours),
      };
    });
  }

  /** APPROVED to IN_PROGRESS, done by the system on the first execution. */
  private async startExecution(
    plan: CondonationPlanDetail,
    user: AuthUser,
    at: IesTransaction,
  ): Promise<void> {
    const change = { from: Status.APPROVED, to: Status.IN_PROGRESS };
    await this.access.changeStatus(plan.id, change, at);
    await this.audit.record(
      {
        userId: user.id,
        action: 'STATUS_CHANGE',
        entity: PLAN_AUDIT_ENTITY,
        entityId: plan.id,
        studentId: plan.beneficiaryId,
        iesId: at.iesId,
        oldValue: { status: change.from },
        newValue: { status: change.to },
        reason: 'First activity execution recorded.',
      },
      at.tx,
    );
  }
}

/** The execution must point to an activity the plan committed to. */
function assertCommittedActivity(
  plan: CondonationPlanDetail,
  planActivityId: string,
): void {
  if (!plan.activities.some((activity) => activity.id === planActivityId)) {
    throw new NotFoundException(
      `Activity "${planActivityId}" does not belong to condonation plan "${plan.id}".`,
    );
  }
}
