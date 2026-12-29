import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type {
  CountRow,
  DashboardFilter,
  DimensionRow,
  InstitutionRow,
  ProgramRow,
  DashboardRows,
} from '../dashboard.types.js';
import { DashboardDao } from './dashboard.dao.js';

@Injectable()
export class PrismaDashboardDao extends DashboardDao {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async aggregate({
    iesId,
    studentId,
    ...query
  }: DashboardFilter): Promise<DashboardRows> {
    const beneficiaryFilter = Prisma.sql`WHERE (${iesId ?? null}::text IS NULL OR b.ies_id = ${iesId})
      AND (${query.programId ?? null}::text IS NULL OR b.program_id = ${query.programId ?? null})
      AND (${query.cohortYear ?? null}::int IS NULL OR b.cohort_year = ${query.cohortYear ?? null})
      AND (${query.sex ?? null}::text IS NULL OR b.sex::text = ${query.sex ?? null})
      AND (${studentId ?? null}::text IS NULL OR b.id = ${studentId ?? null})`;
    const periodFilter = Prisma.sql`AND (${query.periodId ?? null}::text IS NULL OR t.period_id = ${query.periodId ?? null})`;
    const riskPeriodFilter = Prisma.sql`AND (${query.periodId ?? null}::text IS NULL OR r.period_id = ${query.periodId ?? null})`;
    // One current row per student and dimension for every dashboard aggregate.
    const latestRisk = Prisma.sql`(
      SELECT DISTINCT ON (r.ies_id, r.beneficiary_id, r.dimension)
        r.ies_id, r.beneficiary_id, r.dimension, r.level
      FROM public.v_risk_assessments r
      JOIN public.academic_periods p ON p.id = r.period_id
      WHERE true ${riskPeriodFilter}
      ORDER BY r.ies_id, r.beneficiary_id, r.dimension, p.start_date DESC,
        r.calculated_at DESC, r.id DESC
    )`;
    const planPeriodFilter = Prisma.sql`AND (${query.periodId ?? null}::text IS NULL OR p.period_id = ${query.periodId ?? null})`;

    const [
      statuses,
      tracking,
      academic,
      risks,
      dimensions,
      plans,
      byInstitution,
      byProgram,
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
        SELECT r.level::text AS key, COUNT(*)::bigint AS count
        FROM ${latestRisk} r JOIN public.v_beneficiaries b ON b.id = r.beneficiary_id AND b.ies_id = r.ies_id
        ${beneficiaryFilter} AND r.dimension = 'OVERALL'
        GROUP BY r.level`),
      this.prisma.$queryRaw<DimensionRow[]>(Prisma.sql`
        SELECT r.dimension::text AS dimension, r.level::text AS level, COUNT(*)::bigint AS count
        FROM ${latestRisk} r JOIN public.v_beneficiaries b ON b.id = r.beneficiary_id AND b.ies_id = r.ies_id
        ${beneficiaryFilter}
        GROUP BY r.dimension, r.level`),
      this.prisma.$queryRaw<CountRow[]>(Prisma.sql`
        SELECT p.status::text AS key, COUNT(*)::bigint AS count
        FROM public.v_condonation_plans p JOIN public.v_beneficiaries b ON b.id = p.beneficiary_id AND b.ies_id = p.ies_id
        ${beneficiaryFilter} ${planPeriodFilter} GROUP BY p.status`),
      this.prisma.$queryRaw<InstitutionRow[]>(Prisma.sql`
        WITH selected AS (SELECT * FROM public.v_beneficiaries b ${beneficiaryFilter}),
        levels AS (SELECT b.ies_id, COALESCE(r.level::text,'NO_DATA') AS level, COUNT(*) AS n
          FROM selected b LEFT JOIN ${latestRisk} r ON b.id = r.beneficiary_id AND b.ies_id = r.ies_id
          AND r.dimension = 'OVERALL' GROUP BY b.ies_id, COALESCE(r.level::text,'NO_DATA')),
        totals AS (SELECT ies_id,jsonb_object_agg(level,n) AS counts FROM levels GROUP BY ies_id),
        pending AS (SELECT t.ies_id, COUNT(*)::bigint AS n FROM public.v_tracking_records t
          JOIN selected b ON b.id = t.beneficiary_id AND b.ies_id = t.ies_id
          WHERE t.status <> 'CLOSED' ${periodFilter} GROUP BY t.ies_id)
        SELECT i.id AS "iesId", i.name, COUNT(b.id)::bigint AS beneficiaries,
          totals.counts AS "riskByLevel", COALESCE(pending.n,0)::bigint AS "pendingTracking"
        FROM selected b JOIN public.ies i ON i.id = b.ies_id
        JOIN totals ON totals.ies_id = i.id LEFT JOIN pending ON pending.ies_id = i.id
        GROUP BY i.id, i.name, totals.counts, pending.n ORDER BY i.name`),
      this.prisma.$queryRaw<ProgramRow[]>(Prisma.sql`
        WITH selected AS (SELECT * FROM public.v_beneficiaries b ${beneficiaryFilter}),
        levels AS (SELECT b.program_id, COALESCE(r.level::text,'NO_DATA') AS level, COUNT(*) AS n
          FROM selected b LEFT JOIN ${latestRisk} r ON b.id = r.beneficiary_id AND b.ies_id = r.ies_id
          AND r.dimension = 'OVERALL' GROUP BY b.program_id, COALESCE(r.level::text,'NO_DATA')),
        totals AS (SELECT program_id, jsonb_object_agg(level,n) AS counts FROM levels GROUP BY program_id),
        pending AS (SELECT b.program_id, COUNT(*)::bigint AS n FROM public.v_tracking_records t
          JOIN selected b ON b.id = t.beneficiary_id AND b.ies_id = t.ies_id
          WHERE t.status <> 'CLOSED' ${periodFilter} GROUP BY b.program_id)
        SELECT p.id AS "programId", p.name, COUNT(b.id)::bigint AS beneficiaries,
          totals.counts AS "riskByLevel", COALESCE(pending.n,0)::bigint AS "pendingTracking"
        FROM selected b JOIN public.programs p ON p.id = b.program_id AND p.ies_id = b.ies_id
        JOIN totals ON totals.program_id = p.id LEFT JOIN pending ON pending.program_id = p.id
        GROUP BY p.id, p.name, totals.counts, pending.n ORDER BY p.name`),
    ]);
    return {
      statuses,
      tracking,
      academic,
      risks,
      dimensions,
      plans,
      byInstitution,
      byProgram,
    };
  }
}
