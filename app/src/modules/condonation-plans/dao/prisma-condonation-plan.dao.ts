// cspell:words xact hashtext
import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import {
  EvidenceStatus,
  type CondonationPlanStatus,
  type DurationUnit,
  type TrafficLight,
} from '../../../common/enums/index.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import type { Prisma as TenantPrisma } from '../../../generated/prisma-tenant/client.js';
import type {
  CondonationPlan,
  CondonationPlanDetail,
  EvidenceCounts,
  PlanContent,
} from '../condonation-plans.types.js';
import { fromDateColumn, toDateColumn } from './calendar-date.js';
import {
  CondonationPlanDao,
  StalePlanStatusError,
  type IesTransaction,
  type NewCondonationPlan,
  type PlanContentChange,
  type PlanFilter,
  type PlanStatusChange,
} from './condonation-plan.dao.js';
import { planViewRowSchema, type PlanViewRow } from './plan-rows.schema.js';

type TenantClient = TenantPrisma.TransactionClient;

/** First key of the advisory locks on the plans of a beneficiary (HU-15). */
const PLAN_LOCK_NAMESPACE = 15;

const WITH_ACTIVITIES = {
  activities: { orderBy: { createdAt: 'asc' } },
} satisfies TenantPrisma.CondonationPlanInclude;

type StoredPlan = TenantPrisma.CondonationPlanGetPayload<object>;
type StoredPlanWithActivities = TenantPrisma.CondonationPlanGetPayload<{
  include: typeof WITH_ACTIVITIES;
}>;

/** Columns of the consolidated view, with numbers and days in plain types. */
const VIEW_COLUMNS = Prisma.sql`
  id, ies_id, beneficiary_id, period_id, modality, year,
  description, duration_value::float8 AS duration_value, duration_unit,
  intensity_hours::float8 AS intensity_hours, start_date::text AS start_date,
  end_date::text AS end_date, status, review_notes, version, rejection_count,
  traffic_light, created_by_id, approved_by_id, approved_at, created_at,
  updated_at`;

/**
 * Plans stored in the schema of their IES. Writes use the tenant transaction;
 * finding the IES of a plan and the lists use `public.v_condonation_plans`,
 * because a global user sees every IES.
 */
@Injectable()
export class PrismaCondonationPlanDao extends CondonationPlanDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async findIesIdOfPlan(planId: string): Promise<string | null> {
    if (!(await this.viewExists())) return null;
    const rows = await this.prisma.$queryRaw<{ ies_id: string }[]>`
      SELECT ies_id FROM public.v_condonation_plans WHERE id = ${planId} LIMIT 1`;
    return rows[0]?.ies_id ?? null;
  }

  findIesIdOfBeneficiary(beneficiaryId: string): Promise<string | null> {
    return this.tenants.findIesIdOfBeneficiary(beneficiaryId);
  }

  async findAll(
    filter: PlanFilter,
    { page, limit }: PaginationQueryDto,
  ): Promise<PageRows<CondonationPlan>> {
    // Without any IES schema the view has not been built yet.
    if (!(await this.viewExists())) return { data: [], total: 0 };

    const where = toWhere(filter);
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<unknown[]>(Prisma.sql`
        SELECT ${VIEW_COLUMNS} FROM public.v_condonation_plans
        ${where}
        ORDER BY created_at DESC, id
        LIMIT ${limit} OFFSET ${(page - 1) * limit}`),
      this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`
        SELECT COUNT(*)::bigint AS count FROM public.v_condonation_plans ${where}`),
    ]);
    return {
      data: planViewRowSchema.array().parse(rows).map(fromViewRow),
      total: Number(totals[0]?.count ?? 0),
    };
  }

  async findById(
    id: string,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail | null> {
    const client = tenantClient(at);
    const row = await client.condonationPlan.findUnique({
      where: { id },
      include: WITH_ACTIVITIES,
    });
    if (!row) return null;
    return withTotals(client, at.iesId, row);
  }

  async lockBeneficiary(
    beneficiaryId: string,
    at: IesTransaction,
  ): Promise<void> {
    // A function call needs no table name, so it works in any IES schema.
    await tenantClient(at).$executeRaw`
      SELECT pg_advisory_xact_lock(${PLAN_LOCK_NAMESPACE}::int, hashtext(${beneficiaryId}))`;
  }

  async isCondoned(
    beneficiaryId: string,
    at: IesTransaction,
  ): Promise<boolean> {
    const beneficiary = await tenantClient(at).beneficiary.findUnique({
      where: { id: beneficiaryId },
      select: { statusCause: true },
    });
    return beneficiary?.statusCause === 'CONDONATION';
  }

  async findByBeneficiary(
    beneficiaryId: string,
    at: IesTransaction,
  ): Promise<CondonationPlan[]> {
    const rows = await tenantClient(at).condonationPlan.findMany({
      where: { beneficiaryId },
      orderBy: { startDate: 'asc' },
    });
    return rows.map((row) => toPlan(at.iesId, row));
  }

  async create(
    data: NewCondonationPlan,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail> {
    const row = await tenantClient(at).condonationPlan.create({
      data: {
        ...toContentColumns(data),
        beneficiaryId: data.beneficiaryId,
        createdById: data.createdById,
        activities: { create: data.activities.map(toActivityColumns) },
      },
      include: WITH_ACTIVITIES,
    });
    return withTotals(tenantClient(at), at.iesId, row);
  }

  async updateContent(
    id: string,
    { content, replaceActivities }: PlanContentChange,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail> {
    const client = tenantClient(at);
    if (replaceActivities) {
      // Only plans that were never approved are edited, and they have no executions.
      await client.planActivity.deleteMany({ where: { planId: id } });
    }
    const row = await client.condonationPlan.update({
      where: { id },
      data: {
        ...toContentColumns(content),
        ...(replaceActivities && {
          activities: { create: content.activities.map(toActivityColumns) },
        }),
      },
      include: WITH_ACTIVITIES,
    });
    return withTotals(client, at.iesId, row);
  }

  async changeStatus(
    id: string,
    change: PlanStatusChange,
    at: IesTransaction,
  ): Promise<CondonationPlanDetail> {
    const client = tenantClient(at);
    const { from, to, ...columns } = change;
    // The compare-and-set is the guard: a stale status writes nothing.
    const { count } = await client.condonationPlan.updateMany({
      where: { id, status: from },
      data: { ...columns, status: to, updatedAt: new Date() },
    });
    if (count === 0) throw new StalePlanStatusError();

    const row = await client.condonationPlan.findUniqueOrThrow({
      where: { id },
      include: WITH_ACTIVITIES,
    });
    return withTotals(client, at.iesId, row);
  }

  private async viewExists(): Promise<boolean> {
    const [result] = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT to_regclass('public.v_condonation_plans') IS NOT NULL AS found`;
    return result?.found === true;
  }
}

function tenantClient({ tx }: IesTransaction): TenantClient {
  return tx as TenantClient;
}

/** Adds the executed hours and the evidence count to a stored plan. */
async function withTotals(
  client: TenantClient,
  iesId: string,
  row: StoredPlanWithActivities,
): Promise<CondonationPlanDetail> {
  const [executed, evidences] = await Promise.all([
    client.activityExecution.aggregate({
      where: { planActivity: { planId: row.id } },
      _sum: { hours: true },
    }),
    client.evidence.groupBy({
      by: ['status'],
      where: { planId: row.id },
      _count: { _all: true },
    }),
  ]);
  const evidenceCounts: EvidenceCounts = {
    [EvidenceStatus.PENDING]: 0,
    [EvidenceStatus.ACCEPTED]: 0,
    [EvidenceStatus.REJECTED]: 0,
  };
  for (const group of evidences) {
    evidenceCounts[group.status as EvidenceStatus] = group._count._all;
  }
  return {
    ...toPlan(iesId, row),
    activities: row.activities.map((activity) => ({
      id: activity.id,
      catalogItemId: activity.catalogItemId,
      description: activity.description,
      committedHours: activity.committedHours.toNumber(),
    })),
    completedHours: executed._sum.hours?.toNumber() ?? 0,
    evidenceCounts,
  };
}

/** Builds the parameterized filter of the consolidated view. */
function toWhere(filter: PlanFilter): Prisma.Sql {
  const columns: Array<[Exclude<keyof PlanFilter, 'statuses'>, string]> = [
    ['beneficiaryId', 'beneficiary_id'],
    ['iesId', 'ies_id'],
    ['periodId', 'period_id'],
    ['year', 'year'],
  ];
  const conditions = columns
    .filter(([key]) => filter[key] !== undefined)
    .map(([key, column]) => Prisma.sql`${Prisma.raw(column)} = ${filter[key]}`);
  if (filter.statuses) {
    conditions.push(Prisma.sql`status IN (${Prisma.join(filter.statuses)})`);
  }
  return conditions.length
    ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}`
    : Prisma.empty;
}

function toContentColumns(content: PlanContent) {
  return {
    periodId: content.periodId,
    modality: content.modality,
    year: content.year,
    observations: content.observations,
    durationValue: content.durationValue,
    durationUnit: content.durationUnit,
    intensityHours: content.intensityHours,
    startDate: toDateColumn(content.startDate),
    endDate: toDateColumn(content.endDate),
  };
}

function toActivityColumns(activity: PlanContent['activities'][number]) {
  return {
    catalogItemId: activity.catalogItemId,
    description: activity.description,
    committedHours: activity.committedHours,
  };
}

function toPlan(iesId: string, row: StoredPlan): CondonationPlan {
  return {
    id: row.id,
    iesId,
    beneficiaryId: row.beneficiaryId,
    periodId: row.periodId,
    modality: row.modality,
    year: row.year,
    observations: row.observations,
    durationValue: row.durationValue.toNumber(),
    durationUnit: row.durationUnit as DurationUnit,
    intensityHours: row.intensityHours?.toNumber() ?? null,
    startDate: fromDateColumn(row.startDate),
    endDate: fromDateColumn(row.endDate),
    status: row.status as CondonationPlanStatus,
    reviewNotes: row.reviewNotes,
    version: row.version,
    rejectionCount: row.rejectionCount,
    trafficLight: row.trafficLight as TrafficLight | null,
    createdById: row.createdById,
    approvedById: row.approvedById,
    approvedAt: row.approvedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function fromViewRow(row: PlanViewRow): CondonationPlan {
  return {
    id: row.id,
    iesId: row.ies_id,
    beneficiaryId: row.beneficiary_id,
    periodId: row.period_id,
    modality: row.modality,
    year: row.year,
    observations: row.description,
    durationValue: row.duration_value,
    durationUnit: row.duration_unit,
    intensityHours: row.intensity_hours,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status,
    reviewNotes: row.review_notes,
    version: row.version,
    rejectionCount: row.rejection_count,
    trafficLight: row.traffic_light,
    createdById: row.created_by_id,
    approvedById: row.approved_by_id,
    approvedAt: row.approved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
