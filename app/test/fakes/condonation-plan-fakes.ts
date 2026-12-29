// cspell:words Monitorías
import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import type { PageRows } from '../../src/common/dto/page.js';
import type { PaginationQueryDto } from '../../src/common/dto/pagination-query.dto.js';
import {
  CondonationPlanStatus,
  EvidenceStatus,
} from '../../src/common/enums/index.js';
import type {
  ActivityCatalogItem,
  ActivityExecution,
  CondonationPlan,
  CondonationPlanDetail,
  PlanContent,
  PlanVersion,
} from '../../src/modules/condonation-plans/condonation-plans.types.js';
import { ActivityCatalogDao } from '../../src/modules/condonation-plans/dao/activity-catalog.dao.js';
import {
  ActivityExecutionDao,
  type NewActivityExecution,
} from '../../src/modules/condonation-plans/dao/activity-execution.dao.js';
import {
  CondonationPlanDao,
  StalePlanStatusError,
  type IesTransaction,
  type NewCondonationPlan,
  type PlanContentChange,
  type PlanFilter,
  type PlanStatusChange,
} from '../../src/modules/condonation-plans/dao/condonation-plan.dao.js';
import {
  PlanVersionDao,
  type NewPlanVersion,
  type PlanVersionOutcome,
} from '../../src/modules/condonation-plans/dao/plan-version.dao.js';
import { PeriodDirectory } from '../../src/modules/condonation-plans/period-directory.js';
import { sumHours } from '../../src/modules/condonation-plans/rules/plan-content.rules.js';

type StoredPlan = Omit<
  CondonationPlanDetail,
  'completedHours' | 'evidenceCounts'
>;

/** Rows shared by the in-memory DAOs, as the tables of the IES schemas. */
export class InMemoryPlanStore {
  /** Beneficiary id to the IES whose schema holds it. */
  readonly beneficiaries = new Map<string, string>();
  readonly plans = new Map<string, StoredPlan>();
  readonly versions: PlanVersion[] = [];
  readonly executions: ActivityExecution[] = [];
  /** Evidence rows linked to plans; HU-16 will write them. */
  readonly evidences: Array<{ planId: string; status: EvidenceStatus }> = [];
  readonly lockedBeneficiaries: string[] = [];

  completedHours(planId: string): number {
    return sumHours(
      this.executions.filter((e) => e.planId === planId).map((e) => e.hours),
    );
  }

  detail(plan: StoredPlan): CondonationPlanDetail {
    const linked = this.evidences.filter((e) => e.planId === plan.id);
    const count = (status: EvidenceStatus) =>
      linked.filter((e) => e.status === status).length;
    return structuredClone({
      ...plan,
      completedHours: this.completedHours(plan.id),
      evidenceCounts: {
        [EvidenceStatus.PENDING]: count(EvidenceStatus.PENDING),
        [EvidenceStatus.ACCEPTED]: count(EvidenceStatus.ACCEPTED),
        [EvidenceStatus.REJECTED]: count(EvidenceStatus.REJECTED),
      },
    });
  }
}

export class InMemoryCondonationPlanDao extends CondonationPlanDao {
  constructor(readonly store: InMemoryPlanStore) {
    super();
  }

  async findIesIdOfPlan(planId: string): Promise<string | null> {
    return this.store.plans.get(planId)?.iesId ?? null;
  }

  async findIesIdOfBeneficiary(beneficiaryId: string): Promise<string | null> {
    return this.store.beneficiaries.get(beneficiaryId) ?? null;
  }

  async findAll(
    { statuses, ...filter }: PlanFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<CondonationPlan>> {
    const matches = [...this.store.plans.values()]
      .filter((plan) => !statuses || statuses.includes(plan.status))
      .filter((plan) =>
        Object.entries(filter).every(
          ([key, value]) =>
            value === undefined || plan[key as keyof StoredPlan] === value,
        ),
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      data: matches
        .slice((page - 1) * limit, page * limit)
        .map((plan) => summary(plan)),
      total: matches.length,
    };
  }

  async findById(
    id: string,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail | null> {
    const plan = this.store.plans.get(id);
    return plan?.iesId === at.iesId ? this.store.detail(plan) : null;
  }

  async isCondoned(): Promise<boolean> {
    return false;
  }

  async lockBeneficiary(beneficiaryId: string): Promise<void> {
    this.store.lockedBeneficiaries.push(beneficiaryId);
  }

  async findByBeneficiary(beneficiaryId: string): Promise<CondonationPlan[]> {
    return [...this.store.plans.values()]
      .filter((plan) => plan.beneficiaryId === beneficiaryId)
      .map((plan) => summary(plan));
  }

  async create(
    data: NewCondonationPlan,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail> {
    const now = new Date();
    const plan: StoredPlan = {
      ...withActivityIds(data),
      id: randomUUID(),
      iesId: at.iesId,
      beneficiaryId: data.beneficiaryId,
      status: CondonationPlanStatus.DRAFT,
      reviewNotes: null,
      version: 1,
      rejectionCount: 0,
      trafficLight: null,
      createdById: data.createdById,
      approvedById: null,
      approvedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.store.plans.set(plan.id, plan);
    return this.store.detail(plan);
  }

  async updateContent(
    id: string,
    { content, replaceActivities }: PlanContentChange,
  ): Promise<CondonationPlanDetail> {
    const plan = this.get(id);
    const { activities, ...fields } = withActivityIds(content);
    const updated = {
      ...plan,
      ...fields,
      activities: replaceActivities ? activities : plan.activities,
      updatedAt: new Date(),
    };
    this.store.plans.set(id, updated);
    return this.store.detail(updated);
  }

  async changeStatus(
    id: string,
    { from, to, ...columns }: PlanStatusChange,
  ): Promise<CondonationPlanDetail> {
    const plan = this.get(id);
    if (plan.status !== from) throw new StalePlanStatusError();
    const updated = {
      ...plan,
      ...columns,
      status: to,
      updatedAt: new Date(),
    };
    this.store.plans.set(id, updated);
    return this.store.detail(updated);
  }

  private get(id: string): StoredPlan {
    const plan = this.store.plans.get(id);
    if (!plan) throw new Error(`Plan ${id} is not stored.`);
    return plan;
  }
}

export class InMemoryPlanVersionDao extends PlanVersionDao {
  constructor(readonly store: InMemoryPlanStore) {
    super();
  }

  async create(data: NewPlanVersion): Promise<PlanVersion> {
    if (
      this.store.versions.some(
        (v) => v.planId === data.planId && v.version === data.version,
      )
    ) {
      throw new Error('Unique (plan_id, version) violated.');
    }
    const version: PlanVersion = {
      ...structuredClone(data),
      id: randomUUID(),
      status: CondonationPlanStatus.IN_REVIEW,
      comment: null,
      submittedAt: new Date(),
    };
    this.store.versions.push(version);
    return structuredClone(version);
  }

  async recordOutcome(
    planId: string,
    version: number,
    outcome: PlanVersionOutcome,
  ): Promise<void> {
    const row = this.store.versions.find(
      (v) =>
        v.planId === planId &&
        v.version === version &&
        v.status === CondonationPlanStatus.IN_REVIEW,
    );
    if (row) Object.assign(row, outcome);
  }

  async findLatest(planIds: readonly string[]): Promise<PlanVersion[]> {
    return planIds.flatMap((planId) =>
      structuredClone(
        this.store.versions
          .filter((v) => v.planId === planId)
          .sort((a, b) => b.version - a.version)
          .slice(0, 1),
      ),
    );
  }

  async findByPlan(
    planId: string,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<PlanVersion>> {
    const rows = this.store.versions
      .filter((v) => v.planId === planId)
      .sort((a, b) => b.version - a.version);
    return {
      data: structuredClone(rows.slice((page - 1) * limit, page * limit)),
      total: rows.length,
    };
  }
}

export class InMemoryActivityExecutionDao extends ActivityExecutionDao {
  constructor(readonly store: InMemoryPlanStore) {
    super();
  }

  async create(data: NewActivityExecution): Promise<ActivityExecution> {
    const plan = [...this.store.plans.values()].find((p) =>
      p.activities.some((a) => a.id === data.planActivityId),
    );
    if (!plan) throw new Error('Foreign key plan_activity_id violated.');
    const execution: ActivityExecution = {
      ...data,
      id: randomUUID(),
      planId: plan.id,
      createdAt: new Date(),
    };
    this.store.executions.push(execution);
    return { ...execution };
  }

  async findById(id: string): Promise<ActivityExecution | null> {
    const row = this.store.executions.find((e) => e.id === id);
    return row ? { ...row } : null;
  }

  async sumHoursOfPlan(planId: string): Promise<number> {
    return this.store.completedHours(planId);
  }
}

export class InMemoryActivityCatalogDao extends ActivityCatalogDao {
  readonly items: ActivityCatalogItem[] = [
    {
      id: 'activity-volunteering',
      name: 'Voluntariado',
      isOther: false,
      active: true,
    },
    {
      id: 'activity-tutoring',
      name: 'Monitorías',
      isOther: false,
      active: true,
    },
    { id: 'activity-retired', name: 'Retired', isOther: false, active: false },
    { id: 'activity-other', name: 'Otra', isOther: true, active: true },
  ];

  async findActive({
    page,
    limit,
  }: PaginationQueryDto): Promise<PageRows<ActivityCatalogItem>> {
    const active = this.items
      .filter((item) => item.active)
      .sort(
        (a, b) =>
          Number(a.isOther) - Number(b.isOther) || a.name.localeCompare(b.name),
      );
    return {
      data: active.slice((page - 1) * limit, page * limit),
      total: active.length,
    };
  }

  async findByIds(ids: readonly string[]): Promise<ActivityCatalogItem[]> {
    return this.items.filter((item) => ids.includes(item.id));
  }
}

/** Periods by id; an unknown one answers 404 like the HU-05 service. */
export class FakePeriodDirectory extends PeriodDirectory {
  readonly periodIds = new Set<string>(['period-1']);

  async assertExists(periodId: string): Promise<void> {
    if (!this.periodIds.has(periodId)) {
      throw new NotFoundException(
        `Academic period "${periodId}" does not exist.`,
      );
    }
  }
}

function withActivityIds(content: PlanContent) {
  const { activities, ...rest } = structuredClone(content);
  return {
    ...rest,
    activities: activities.map((activity) => ({
      ...activity,
      id: randomUUID(),
    })),
  };
}

/** A stored plan without its activities, as the list rows are. */
function summary(plan: StoredPlan): CondonationPlan {
  const copy: Partial<StoredPlan> = structuredClone(plan);
  delete copy.activities;
  return copy as CondonationPlan;
}
