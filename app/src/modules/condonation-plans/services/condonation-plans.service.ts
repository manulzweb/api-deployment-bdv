import { Role } from '../../../common/enums/index.js';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import { toPage } from '../../../common/utils/to-page.js';
import { ScopeService } from '../../auth/index.js';
import type {
  CondonationPlan,
  CondonationPlanDetail,
  PlanContent,
  PlanVersion,
} from '../condonation-plans.types.js';
import { ActivityCatalogDao } from '../dao/activity-catalog.dao.js';
import {
  CondonationPlanDao,
  type PlanFilter,
} from '../dao/condonation-plan.dao.js';
import { PlanVersionDao } from '../dao/plan-version.dao.js';
import type { CreatePlanDto } from '../dto/create-plan.dto.js';
import type { PlanQueryDto } from '../dto/plan-query.dto.js';
import type { UpdatePlanDto } from '../dto/update-plan.dto.js';
import { PeriodDirectory } from '../period-directory.js';
import {
  assertCatalogActivities,
  assertNoOverlappingPlan,
  assertPlanDates,
  planContentOf,
  totalCommittedHours,
} from '../rules/plan-content.rules.js';
import { assertPlanEditable } from '../rules/plan-status.rules.js';
import {
  asSeenByStudent,
  detailAsSeenByStudent,
  isSeenInReview,
  statusesSeenByStudent,
} from '../rules/plan-visibility.rules.js';
import { PlanAccessService } from './plan-access.service.js';

export const PLAN_AUDIT_ENTITY = 'condonation_plan';

/** Content fields as the operator sends them, before the system adds intensity. */
type PlanContentInput = Omit<
  PlanContent,
  'intensityHours' | 'observations' | 'activities'
> & {
  observations?: string | null;
  activities: Array<{
    catalogItemId: string;
    description?: string | null;
    committedHours: number;
  }>;
};

/**
 * Proposal phase of the condonation plan (HU-15, F9 steps 1, 2 and 5):
 * create, read and correct a plan, and read its version history.
 */
@Injectable()
export class CondonationPlansService {
  constructor(
    private readonly plans: CondonationPlanDao,
    private readonly versions: PlanVersionDao,
    private readonly catalog: ActivityCatalogDao,
    private readonly periods: PeriodDirectory,
    private readonly access: PlanAccessService,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
    private readonly scope: ScopeService,
  ) {}

  /** Creates a DRAFT plan for a beneficiary within the user's scope. */
  async create(
    { beneficiaryId, ...input }: CreatePlanDto,
    user: AuthUser,
  ): Promise<CondonationPlanDetail> {
    const iesId = await this.plans.findIesIdOfBeneficiary(beneficiaryId);
    if (!iesId) {
      throw new NotFoundException(
        `Beneficiary "${beneficiaryId}" does not exist.`,
      );
    }
    await this.scope.assertStudentAccess(user, { id: beneficiaryId, iesId });
    const content = await this.buildContent(input);

    return this.transactions.run(iesId, async (tx) => {
      const at = { iesId, tx };
      await this.plans.lockBeneficiary(beneficiaryId, at);
      if (await this.plans.isCondoned(beneficiaryId, at)) {
        throw new ConflictException(
          'Condonation is already closed for this beneficiary.',
        );
      }
      const otherPlans = await this.plans.findByBeneficiary(beneficiaryId, at);
      assertNoOverlappingPlan(content, otherPlans);

      const created = await this.plans.create(
        { ...content, beneficiaryId, createdById: user.id },
        at,
      );
      await this.audit.record(
        {
          userId: user.id,
          action: 'CREATE',
          entity: PLAN_AUDIT_ENTITY,
          entityId: created.id,
          studentId: beneficiaryId,
          iesId,
          newValue: { ...content, status: created.status },
        },
        tx,
      );
      return created;
    });
  }

  /** Lists the plans of the user's scope; client filters only narrow it. */
  async findAll(
    { page, limit, status, ...filters }: PlanQueryDto,
    user: AuthUser,
  ): Promise<Page<CondonationPlan>> {
    const scoped = this.restrictToScope(filters, user);
    if (!scoped) return toPage([], 0, { page, limit });
    const isStudent = user.role === Role.STUDENT;
    if (status) {
      scoped.statuses = isStudent ? statusesSeenByStudent(status) : [status];
    }
    if (scoped.statuses?.length === 0) return toPage([], 0, { page, limit });

    const { data, total } = await this.plans.findAll(scoped, { page, limit });
    return toPage(isStudent ? await this.asSeenByStudent(data) : data, total, {
      page,
      limit,
    });
  }

  /** A plan with its activities and its consolidated hours. */
  findOne(id: string, user: AuthUser): Promise<CondonationPlanDetail> {
    return this.access.withPlan(id, user, async (plan, at) => {
      if (user.role !== Role.STUDENT) return plan;
      const [submitted] = await this.versions.findLatest([plan.id], at.tx);
      return detailAsSeenByStudent(plan, submitted);
    });
  }

  /** Corrects a draft or a rejected plan; `activities` replaces the list. */
  update(
    id: string,
    dto: UpdatePlanDto,
    user: AuthUser,
  ): Promise<CondonationPlanDetail> {
    return this.access.withLockedPlan(id, user, async (plan, at) => {
      assertPlanEditable(plan.status);
      const content = await this.buildContent({
        ...planContentOf(plan),
        ...dto,
      });
      const updated = await this.plans.updateContent(
        plan.id,
        { content, replaceActivities: dto.activities !== undefined },
        at,
      );

      await this.audit.record(
        {
          userId: user.id,
          action: 'UPDATE',
          entity: PLAN_AUDIT_ENTITY,
          entityId: plan.id,
          studentId: plan.beneficiaryId,
          iesId: at.iesId,
          oldValue: planContentOf(plan),
          newValue: content,
        },
        at.tx,
      );
      return updated;
    });
  }

  /** Snapshots sent to review, newest first (F9 step 5). */
  findVersions(
    id: string,
    pagination: PaginationQueryDto,
    user: AuthUser,
  ): Promise<Page<PlanVersion>> {
    return this.access.withPlan(id, user, async (plan, at) => {
      const { data, total } = await this.versions.findByPlan(
        plan.id,
        pagination,
        at.tx,
      );
      return toPage(data, total, pagination);
    });
  }

  /**
   * Checks the period, the dates and the catalog, and computes the total
   * intensity from the committed hours (F9 step 2).
   */
  private async buildContent(input: PlanContentInput): Promise<PlanContent> {
    assertPlanDates(input.startDate, input.endDate);
    await this.periods.assertExists(input.periodId);

    const activities = input.activities.map((activity) => ({
      catalogItemId: activity.catalogItemId,
      description: activity.description ?? null,
      committedHours: activity.committedHours,
    }));
    const catalogIds = [...new Set(activities.map((a) => a.catalogItemId))];
    assertCatalogActivities(
      activities,
      await this.catalog.findByIds(catalogIds),
    );

    return {
      periodId: input.periodId,
      modality: input.modality,
      year: input.year,
      observations: input.observations ?? null,
      durationValue: input.durationValue,
      durationUnit: input.durationUnit,
      intensityHours: totalCommittedHours(activities),
      startDate: input.startDate,
      endDate: input.endDate,
      activities,
    };
  }

  /** Hides the rejections of a page of plans, all of the same student. */
  private async asSeenByStudent(
    data: CondonationPlan[],
  ): Promise<CondonationPlan[]> {
    const inReview = data.filter(({ status }) => isSeenInReview(status));
    if (!inReview[0]) return data.map((plan) => asSeenByStudent(plan));

    const ids = inReview.map(({ id }) => id);
    const submitted = await this.transactions.run(inReview[0].iesId, (tx) =>
      this.versions.findLatest(ids, tx),
    );
    const byPlan = new Map(submitted.map((row) => [row.planId, row]));
    return data.map((plan) => asSeenByStudent(plan, byPlan.get(plan.id)));
  }

  /** Intersects the client filters with the scope of the shared policy. */
  private restrictToScope(
    filters: PlanFilter,
    user: AuthUser,
  ): PlanFilter | null {
    const { iesId, studentId } = this.scope.filterFor(user);
    if (studentId !== undefined) {
      const asked = filters.beneficiaryId;
      if (asked !== undefined && asked !== studentId) return null;
      if (user.scope.type !== 'STUDENT' || !user.scope.iesId) return null;
      if (filters.iesId && filters.iesId !== user.scope.iesId) return null;
      return { ...filters, iesId: user.scope.iesId, beneficiaryId: studentId };
    }
    if (iesId === undefined) return filters;
    if (filters.iesId !== undefined && filters.iesId !== iesId) return null;
    return { ...filters, iesId };
  }
}
