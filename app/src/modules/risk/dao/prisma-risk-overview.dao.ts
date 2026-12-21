import { Injectable } from '@nestjs/common';
import type { PageRows } from '../../../common/dto/page.js';
import {
  BeneficiaryStatus,
  FollowUpStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import { Prisma as PublicPrisma } from '../../../generated/prisma/client.js';
import type { Prisma } from '../../../generated/prisma-tenant/client.js';
import type {
  AlertHistoryQuery,
  AlertsQuery,
  StudentRiskQuery,
} from '../dto/risk-overview.dto.js';
import type {
  AlertHistoryEntry,
  AlertSummary,
  StudentRisk,
} from '../risk-overview.types.js';
import { RiskOverviewDao } from './risk-overview.dao.js';

const sql = PublicPrisma.sql;

const alertColumns = sql`a.id, a.ies_id AS "iesId", i.name AS "iesName",
  a.beneficiary_id AS "beneficiaryId", b.full_name AS "studentName",
  a.alert_type AS "alertType", a.reason, a.status::text AS status,
  a.created_at AS "createdAt", a.closed_at AS "closedAt",
  a.closing_reason AS "closingReason"`;

const alertSource = sql`public.v_alerts a
  JOIN public.v_beneficiaries b ON b.id = a.beneficiary_id AND b.ies_id = a.ies_id
  JOIN public.ies i ON i.id = a.ies_id`;

@Injectable()
export class PrismaRiskOverviewDao extends RiskOverviewDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }

  async alerts(query: AlertsQuery): Promise<PageRows<AlertSummary>> {
    if (!(await this.hasViews())) return { data: [], total: 0 };
    const where = sql`WHERE a.status::text = ${query.status}
      AND (${query.iesId ?? null}::text IS NULL OR a.ies_id = ${query.iesId ?? null})`;
    const [data, total] = await Promise.all([
      this.prisma.$queryRaw<AlertSummary[]>(sql`
        SELECT ${alertColumns} FROM ${alertSource} ${where}
        ORDER BY a.created_at, a.id
        LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`),
      this.count(sql`SELECT COUNT(*) AS total FROM ${alertSource} ${where}`),
    ]);
    return { data, total };
  }

  async alert(id: string): Promise<AlertSummary | null> {
    if (!(await this.hasViews())) return null;
    const rows = await this.prisma.$queryRaw<AlertSummary[]>(sql`
      SELECT ${alertColumns} FROM ${alertSource} WHERE a.id = ${id}`);
    return rows[0] ?? null;
  }

  async closeAlert(
    id: string,
    reason: string,
    closedAt: Date,
    tx: Transaction,
  ): Promise<boolean> {
    const client = tx as Prisma.TransactionClient;
    const { count } = await client.alert.updateMany({
      where: { id, status: FollowUpStatus.OPEN },
      data: {
        status: FollowUpStatus.CLOSED,
        closedAt,
        closingReason: reason,
      },
    });
    if (!count) return false;
    const alert = await client.alert.findUniqueOrThrow({
      where: { id },
      select: {
        riskAssessmentId: true,
        riskAssessment: { select: { level: true } },
      },
    });
    await client.alertHistory.create({
      data: {
        alertId: id,
        riskAssessmentId: alert.riskAssessmentId,
        level: alert.riskAssessment?.level ?? null,
        reason,
      },
    });
    return true;
  }

  async history(
    { id, iesId }: Pick<AlertSummary, 'id' | 'iesId'>,
    { page, limit }: AlertHistoryQuery,
  ): Promise<PageRows<AlertHistoryEntry>> {
    const client = await this.tenants.forIes(iesId);
    const where = { alertId: id };
    const [data, total] = await Promise.all([
      client.alertHistory.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          riskAssessmentId: true,
          level: true,
          reason: true,
          createdAt: true,
        },
      }),
      client.alertHistory.count({ where }),
    ]);
    return { data, total };
  }

  async students(query: StudentRiskQuery): Promise<PageRows<StudentRisk>> {
    if (!(await this.hasViews())) return { data: [], total: 0 };
    // Latest assessment of each dimension, by period and then by calculation.
    const source = sql`(
      WITH latest AS (
        SELECT DISTINCT ON (r.ies_id, r.beneficiary_id, r.dimension)
          r.ies_id, r.beneficiary_id, r.dimension::text AS dimension,
          r.level::text AS level, r.trend::text AS trend
        FROM public.v_risk_assessments r
        JOIN public.academic_periods p ON p.id = r.period_id
        WHERE (${query.periodId ?? null}::text IS NULL OR r.period_id = ${query.periodId ?? null})
        ORDER BY r.ies_id, r.beneficiary_id, r.dimension, p.start_date DESC,
          r.calculated_at DESC, r.id DESC
      )
      SELECT b.id AS "beneficiaryId", b.full_name AS "studentName",
        b.ies_id AS "iesId", i.name AS "iesName", b.program_id AS "programId",
        b.current_semester AS "currentSemester",
        COALESCE(MAX(l.level) FILTER (WHERE l.dimension = 'OVERALL'), 'NO_DATA') AS level,
        MAX(l.trend) FILTER (WHERE l.dimension = 'OVERALL') AS trend,
        COALESCE(jsonb_object_agg(l.dimension, l.level)
          FILTER (WHERE l.dimension IS NOT NULL), '{}'::jsonb) AS dimensions
      FROM public.v_beneficiaries b
      JOIN public.ies i ON i.id = b.ies_id
      LEFT JOIN latest l ON l.beneficiary_id = b.id AND l.ies_id = b.ies_id
      WHERE b.status::text = ${BeneficiaryStatus.ACTIVE}
        AND (${query.iesId ?? null}::text IS NULL OR b.ies_id = ${query.iesId ?? null})
        AND (${query.programId ?? null}::text IS NULL OR b.program_id = ${query.programId ?? null})
      GROUP BY b.id, b.full_name, b.ies_id, i.name, b.program_id,
        b.current_semester
    ) s
    WHERE (${query.level ?? null}::text IS NULL OR s.level = ${query.level ?? null})`;
    const [data, total] = await Promise.all([
      this.prisma.$queryRaw<StudentRisk[]>(sql`
        SELECT s.* FROM ${source}
        ORDER BY array_position(ARRAY['HIGH','MODERATE','LOW','MINIMAL','NO_DATA'], s.level),
          s."studentName", s."beneficiaryId"
        LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`),
      this.count(sql`SELECT COUNT(*) AS total FROM ${source}`),
    ]);
    return { data, total };
  }

  private async count(query: PublicPrisma.Sql): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ total: bigint }[]>(query);
    return Number(row?.total ?? 0);
  }

  /** The consolidated views exist only once some IES has a schema. */
  private async hasViews(): Promise<boolean> {
    const [row] = await this.prisma.$queryRaw<{ found: boolean }[]>`
      SELECT to_regclass('public.v_alerts') IS NOT NULL AS found`;
    return Boolean(row?.found);
  }
}
