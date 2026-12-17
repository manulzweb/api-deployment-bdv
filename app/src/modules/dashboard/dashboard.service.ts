import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/decorators/index.js';
import { ScopeService } from '../auth/index.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { DashboardAnalytics, DashboardQuery } from './dashboard.schema.js';

type CountRow = { key: string; count: bigint | number };
type DimensionRow = {
  dimension: string;
  level: string;
  count: bigint | number;
};
type InstitutionRow = {
  iesId: string;
  name: string;
  beneficiaries: bigint | number;
  highRisk: bigint | number;
  pendingTracking: bigint | number;
};

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  async analytics(
    query: DashboardQuery,
    user: AuthUser,
  ): Promise<DashboardAnalytics> {
    const scoped = this.scope.filterFor(user);
    if (query.iesId && scoped.iesId && scoped.iesId !== query.iesId)
      throw new NotFoundException();
    if (query.iesId && !scoped.iesId)
      await this.scope.assertIesAccess(user, query.iesId);
    const iesId = scoped.iesId ?? query.iesId;
    if (scoped.studentId && query.iesId) throw new NotFoundException();

    const beneficiaryFilter = Prisma.sql`WHERE (${iesId ?? null}::text IS NULL OR b.ies_id = ${iesId})
      AND (${query.programId ?? null}::text IS NULL OR b.program_id = ${query.programId ?? null})
      AND (${query.cohortYear ?? null}::int IS NULL OR b.cohort_year = ${query.cohortYear ?? null})
      AND (${query.sex ?? null}::text IS NULL OR b.sex = ${query.sex ?? null})
      AND (${scoped.studentId ?? null}::text IS NULL OR b.id = ${scoped.studentId ?? null})`;
    const periodFilter = Prisma.sql`AND (${query.periodId ?? null}::text IS NULL OR t.period_id = ${query.periodId ?? null})`;
    const riskPeriodFilter = Prisma.sql`AND (${query.periodId ?? null}::text IS NULL OR r.period_id = ${query.periodId ?? null})`;
    const planPeriodFilter = Prisma.sql`AND (${query.periodId ?? null}::text IS NULL OR p.period_id = ${query.periodId ?? null})`;

    const [
      statuses,
      tracking,
      academic,
      risks,
      dimensions,
      plans,
      byInstitution,
    ] = await Promise.all([
      this.prisma.$queryRaw<CountRow[]>(Prisma.sql`
        SELECT b.status::text AS key, COUNT(*)::bigint AS count
        FROM public.v_beneficiaries b ${beneficiaryFilter} GROUP BY b.status`),
      this.prisma.$queryRaw<
        {
          total: bigint;
          closed: bigint;
          normalized: number | null;
          attendance: number | null;
        }[]
      >(Prisma.sql`
        SELECT COUNT(*)::bigint AS total,
          COUNT(*) FILTER (WHERE t.status = 'CLOSED')::bigint AS closed,
          AVG(t.normalized_grade)::float8 AS normalized,
          AVG(t.attendance_pct)::float8 AS attendance
        FROM public.v_tracking_records t JOIN public.v_beneficiaries b ON b.id = t.beneficiary_id AND b.ies_id = t.ies_id
        ${beneficiaryFilter} ${periodFilter}`),
      this.prisma.$queryRaw<CountRow[]>(Prisma.sql`
        SELECT t.academic_status::text AS key, COUNT(*)::bigint AS count
        FROM public.v_tracking_records t JOIN public.v_beneficiaries b ON b.id = t.beneficiary_id AND b.ies_id = t.ies_id
        ${beneficiaryFilter} ${periodFilter} GROUP BY t.academic_status`),
      this.prisma.$queryRaw<CountRow[]>(Prisma.sql`
        SELECT r.level::text AS key, COUNT(DISTINCT r.beneficiary_id)::bigint AS count
        FROM public.v_risk_assessments r JOIN public.v_beneficiaries b ON b.id = r.beneficiary_id AND b.ies_id = r.ies_id
        ${beneficiaryFilter} ${riskPeriodFilter} AND r.dimension = 'OVERALL'
          AND (${query.periodId ?? null}::text IS NOT NULL OR r.period_id = (SELECT r3.period_id FROM public.v_risk_assessments r3
            WHERE r3.ies_id = r.ies_id AND r3.beneficiary_id = r.beneficiary_id AND r3.dimension = 'OVERALL'
            ORDER BY r3.calculated_at DESC LIMIT 1))
          AND r.calculated_at = (SELECT MAX(r2.calculated_at) FROM public.v_risk_assessments r2
            WHERE r2.ies_id = r.ies_id AND r2.beneficiary_id = r.beneficiary_id AND r2.period_id = r.period_id AND r2.dimension = r.dimension)
        GROUP BY r.level`),
      this.prisma.$queryRaw<DimensionRow[]>(Prisma.sql`
        SELECT r.dimension::text AS dimension, r.level::text AS level, COUNT(DISTINCT r.beneficiary_id)::bigint AS count
        FROM public.v_risk_assessments r JOIN public.v_beneficiaries b ON b.id = r.beneficiary_id AND b.ies_id = r.ies_id
        ${beneficiaryFilter} ${riskPeriodFilter}
          AND r.calculated_at = (SELECT MAX(r2.calculated_at) FROM public.v_risk_assessments r2
            WHERE r2.ies_id = r.ies_id AND r2.beneficiary_id = r.beneficiary_id AND r2.period_id = r.period_id AND r2.dimension = r.dimension)
          AND (${query.periodId ?? null}::text IS NOT NULL OR r.period_id = (SELECT r3.period_id FROM public.v_risk_assessments r3
            WHERE r3.ies_id = r.ies_id AND r3.beneficiary_id = r.beneficiary_id AND r3.dimension = r.dimension
            ORDER BY r3.calculated_at DESC LIMIT 1))
        GROUP BY r.dimension, r.level`),
      this.prisma.$queryRaw<CountRow[]>(Prisma.sql`
        SELECT p.status::text AS key, COUNT(*)::bigint AS count
        FROM public.v_condonation_plans p JOIN public.v_beneficiaries b ON b.id = p.beneficiary_id AND b.ies_id = p.ies_id
        ${beneficiaryFilter} ${planPeriodFilter} GROUP BY p.status`),
      this.prisma.$queryRaw<InstitutionRow[]>(Prisma.sql`
        WITH selected AS (SELECT * FROM public.v_beneficiaries b ${beneficiaryFilter}),
        high AS (SELECT r.ies_id, COUNT(DISTINCT r.beneficiary_id)::bigint AS n FROM public.v_risk_assessments r
          JOIN selected b ON b.id = r.beneficiary_id AND b.ies_id = r.ies_id
          WHERE r.level = 'HIGH' AND r.dimension = 'OVERALL' ${riskPeriodFilter}
            AND (${query.periodId ?? null}::text IS NOT NULL OR r.period_id = (SELECT r3.period_id FROM public.v_risk_assessments r3
              WHERE r3.ies_id = r.ies_id AND r3.beneficiary_id = r.beneficiary_id AND r3.dimension = 'OVERALL'
              ORDER BY r3.calculated_at DESC LIMIT 1)) GROUP BY r.ies_id),
        pending AS (SELECT t.ies_id, COUNT(*)::bigint AS n FROM public.v_tracking_records t
          JOIN selected b ON b.id = t.beneficiary_id AND b.ies_id = t.ies_id
          WHERE t.status <> 'CLOSED' ${periodFilter} GROUP BY t.ies_id)
        SELECT i.id AS "iesId", i.name, COUNT(b.id)::bigint AS beneficiaries,
          COALESCE(high.n,0)::bigint AS "highRisk", COALESCE(pending.n,0)::bigint AS "pendingTracking"
        FROM selected b JOIN public.ies i ON i.id = b.ies_id
        LEFT JOIN high ON high.ies_id = i.id LEFT JOIN pending ON pending.ies_id = i.id
        GROUP BY i.id, i.name, high.n, pending.n ORDER BY i.name`),
    ]);
    const count = (rows: CountRow[], key: string) =>
      Number(rows.find((r) => r.key === key)?.count ?? 0);
    const statusMap = Object.fromEntries(
      statuses.map(({ key, count: n }) => [key, Number(n)]),
    );
    const riskMap = Object.fromEntries(
      risks.map(({ key, count: n }) => [key, Number(n)]),
    );
    const dimensionMap: Record<string, Record<string, number>> = {};
    for (const row of dimensions)
      (dimensionMap[row.dimension] ??= {})[row.level] = Number(row.count);
    const totalBeneficiaries = Object.values(statusMap).reduce(
      (a, b) => a + b,
      0,
    );
    const totalTracking = Number(tracking[0]?.total ?? 0);
    const closedTracking = Number(tracking[0]?.closed ?? 0);
    return {
      beneficiaries: {
        total: totalBeneficiaries,
        active: statusMap.ACTIVE ?? 0,
        byStatus: statusMap,
      },
      tracking: {
        total: totalTracking,
        closed: closedTracking,
        pending: totalTracking - closedTracking,
        completionPct: totalTracking
          ? Math.round((closedTracking / totalTracking) * 1000) / 10
          : 0,
        normalizedGrade: tracking[0]?.normalized ?? null,
        attendancePct: tracking[0]?.attendance ?? null,
        passed: count(academic, 'PASSED'),
        atRisk: count(academic, 'AT_RISK'),
        failed: count(academic, 'FAILED'),
      },
      risk: {
        high: riskMap.HIGH ?? 0,
        withoutData: Math.max(
          0,
          totalBeneficiaries -
            Object.values(riskMap).reduce((a, b) => a + b, 0),
        ),
        byLevel: riskMap,
        byDimension: dimensionMap,
      },
      plans: {
        total: plans.reduce((n, row) => n + Number(row.count), 0),
        inProgress: count(plans, 'IN_PROGRESS'),
        pendingReview: count(plans, 'IN_REVIEW'),
      },
      byInstitution: byInstitution.map((row) => ({
        iesId: row.iesId,
        name: row.name,
        beneficiaries: Number(row.beneficiaries),
        highRisk: Number(row.highRisk),
        pendingTracking: Number(row.pendingTracking),
      })),
    };
  }
}
