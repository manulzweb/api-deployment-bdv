import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import {
  Role,
  CondonationPlanStatus as Status,
} from '../../../common/enums/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import type { ClosePlanDto } from '../dto/closure.dto.js';
import { CondonationPlanDao } from '../dao/condonation-plan.dao.js';
import { ClosureDao } from '../dao/closure.dao.js';
import { PlanAccessService } from './plan-access.service.js';
import { planContentOf } from '../rules/plan-content.rules.js';
import type { CondonationPlanDetail } from '../condonation-plans.types.js';

export function assertClosureReady(plan: CondonationPlanDetail) {
  if (plan.status !== Status.COMPLETED)
    throw new ConflictException('The plan must be completed.');
  const hours = planContentOf(plan).intensityHours;
  if (hours <= 0 || plan.completedHours < hours)
    throw new ConflictException('The committed hours have not been fulfilled.');
  if (plan.evidenceCounts.PENDING || !plan.evidenceCounts.ACCEPTED)
    throw new ConflictException(
      'An accepted evidence file and no pending reviews are required.',
    );
}

@Injectable()
export class ClosureService {
  constructor(
    private readonly access: PlanAccessService,
    private readonly plans: CondonationPlanDao,
    private readonly records: ClosureDao,
    private readonly audit: AuditLogger,
  ) {}
  read(id: string, user: AuthUser) {
    return this.access.withPlan(id, user, async (plan, at) => {
      const record = await this.records.find(plan, at);
      if (!record) throw new NotFoundException('Closing record not found.');
      return record;
    });
  }
  async close(id: string, dto: ClosePlanDto, user: AuthUser) {
    if (user.role !== Role.ADMIN)
      throw new ForbiddenException(
        'Only administrators can certify completion.',
      );
    return this.access.withPlan(id, user, async (original, at) => {
      await this.plans.lockBeneficiary(original.beneficiaryId, at);
      const plan = await this.plans.findById(id, at);
      if (!plan) throw new NotFoundException();
      assertClosureReady(plan);
      const others = await this.plans.findByBeneficiary(plan.beneficiaryId, at);
      if (others.some((item) => item.status !== Status.COMPLETED))
        throw new ConflictException('Other plans remain incomplete.');
      const record = await this.records.issue(plan, dto.reason, user.id, at);
      if (!record)
        throw new ConflictException(
          'The beneficiary must be a graduate awaiting condonation.',
        );
      await this.audit.record(
        {
          action: 'STATUS_CHANGE',
          entity: 'beneficiary',
          entityId: plan.beneficiaryId,
          studentId: plan.beneficiaryId,
          iesId: at.iesId,
          userId: user.id,
          reason: dto.reason,
          oldValue: { status: 'GRADUATED', cause: 'GRADUATION' },
          newValue: {
            ...record,
            requirementsVerified: dto.requirementsVerified,
          },
        },
        at.tx,
      );
      return record;
    });
  }
}
