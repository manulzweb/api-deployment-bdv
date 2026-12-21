// cspell:words xact hashtextextended
import { Injectable } from '@nestjs/common';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  RiskDimension,
  RiskLevel,
  RiskTrend,
} from '../../../common/enums/index.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { TenantPrismaService } from '../../../database/tenant-prisma.service.js';
import {
  Prisma,
  FollowUpStatus,
} from '../../../generated/prisma-tenant/client.js';
import { z } from 'zod';
import type { RiskTarget, StoredAssessment } from '../risk.types.js';
import { RiskDao, type RiskJob } from './risk.dao.js';
import { readSources } from './risk-sources.js';
import type { RiskHistoryQuery } from '../dto/risk.dto.js';
type Client = Prisma.TransactionClient;
const JOB_BATCH_SIZE = 25;
const RETRY_SECONDS = 60;
const ALERT_TYPE = 'RISK_ESCALATION';
const storedRow = z.object({
  id: z.string(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  dimension: z.enum(RiskDimension),
  level: z.enum(RiskLevel),
  trend: z.enum(RiskTrend).nullable(),
  score: z.number().nullable(),
  calculatedAt: z.date(),
  appliedRules: z.union([
    z.record(z.string(), z.unknown()),
    z.array(z.unknown()),
  ]),
});

async function previousRows(
  client: Client,
  schema: string,
  { beneficiaryId, periodId }: RiskTarget,
) {
  // The schema comes only from TenantPrismaService, never from user input.
  const rows =
    await client.$queryRaw`SELECT DISTINCT ON(r.dimension::text, (r.period_id=current_period.id))
 r.id,r.beneficiary_id AS "beneficiaryId", r.period_id AS "periodId",r.dimension::text AS dimension,
 r.level::text, r.trend::text, r.score::float8,r.applied_rules AS "appliedRules",r.calculated_at AS "calculatedAt"
 FROM ${Prisma.raw(`"${schema}"`)}.risk_assessments r
 JOIN public.academic_periods p ON p.id=r.period_id
 JOIN public.academic_periods current_period ON current_period.id=${periodId}
 WHERE r.beneficiary_id=${beneficiaryId} AND (r.period_id=current_period.id OR
   (p.start_date<current_period.start_date AND r.level<>'NO_DATA'))
 ORDER BY r.dimension::text,(r.period_id=current_period.id) DESC,p.start_date DESC,r.calculated_at DESC,r.id DESC`;
  return storedRow.array().parse(rows);
}

async function lockTarget(
  client: Client,
  target: RiskTarget & { revision?: string },
) {
  const { periodId, iesId, beneficiaryId, revision } = target;
  // Serialize the worker and synchronous writes, even before a sheet exists.
  await client.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify([iesId, beneficiaryId])},0))`;
  const [row] = await client.$queryRaw<
    { id: string }[]
  >`SELECT p.id FROM public.academic_periods p
 JOIN public.beneficiary_index b ON b.ies_id=${iesId} AND b.beneficiary_id=${beneficiaryId}
 WHERE p.id=${periodId} AND (
   (p.status='OPEN' AND NOT EXISTS (
     SELECT 1 FROM public.period_ies_configs i WHERE i.ies_id=${iesId} AND i.period_id=p.id AND i.closed))
   OR EXISTS (
     SELECT 1 FROM public.risk_jobs j WHERE j.ies_id=${iesId} AND j.period_id=p.id
       AND j.beneficiary_id=${beneficiaryId} AND j.is_final AND j.revision=${revision ?? null}::uuid)
 )
 FOR SHARE OF p`;
  return Boolean(row);
}

@Injectable()
export class PrismaRiskDao extends RiskDao {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenants: TenantPrismaService,
  ) {
    super();
  }
  institutionOf(beneficiaryId: string) {
    return this.tenants.findIesIdOfBeneficiary(beneficiaryId);
  }
  async periodExists(periodId: string) {
    return Boolean(
      await this.prisma.academicPeriod.findUnique({
        where: { id: periodId },
        select: { id: true },
      }),
    );
  }
  async current(target: RiskTarget) {
    const client = await this.tenants.forIes(target.iesId);
    const rows = await previousRows(
      client,
      await this.tenants.schemaOf(target.iesId),
      target,
    );
    return rows.filter((row) => row.periodId === target.periodId);
  }
  async historyPage(
    { iesId, beneficiaryId }: Omit<RiskTarget, 'periodId'>,
    query: RiskHistoryQuery,
  ) {
    const client = await this.tenants.forIes(iesId);
    const where = {
      beneficiaryId,
      periodId: query.periodId,
      dimension: query.dimension,
    };
    const [rows, total] = await client.$transaction(
      [
        client.riskAssessment.findMany({
          where,
          orderBy: [{ calculatedAt: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        }),
        client.riskAssessment.count({ where }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
    const data = rows.map((row) =>
      storedRow.parse({ ...row, score: row.score?.toNumber() ?? null }),
    );
    return { data, total };
  }
  async load(target: RiskTarget, tx: Transaction) {
    const client = tx as Client;
    if (!(await lockTarget(client, target))) return null;
    const context = await readSources(client, target);
    const previous = await previousRows(
      client,
      await this.tenants.schemaOf(target.iesId),
      target,
    );
    return { ...context, previous };
  }
  async append(rows: StoredAssessment[], tx: Transaction) {
    await (tx as Client).riskAssessment.createMany({
      data: rows.map((row) => ({
        ...row,
        appliedRules: row.appliedRules as Prisma.InputJsonObject,
      })),
    });
  }
  async syncAlert(row: StoredAssessment, tx: Transaction) {
    const client = tx as Client;
    const where = {
      beneficiaryId: row.beneficiaryId,
      alertType: ALERT_TYPE,
      status: FollowUpStatus.OPEN,
      riskAssessment: { periodId: row.periodId },
    };
    const active = await client.alert.findFirst({
      where,
      select: { id: true },
    });
    const elevated =
      row.level === RiskLevel.HIGH || row.level === RiskLevel.MODERATE;
    if (active && !elevated) {
      await client.alert.updateMany({
        where,
        data: {
          status: FollowUpStatus.CLOSED,
          closedAt: row.calculatedAt,
          closingReason: 'Overall risk decreased.',
        },
      });
      return;
    }
    if (!elevated) return;
    const data = {
      riskAssessmentId: row.id,
      reason: `Overall risk is ${row.level}.`,
    };
    if (active) {
      await client.alert.update({ where: { id: active.id }, data });
      return;
    }
    await client.alert.create({
      data: {
        ...data,
        beneficiaryId: row.beneficiaryId,
        alertType: ALERT_TYPE,
      },
    });
  }
  async pending(): Promise<RiskJob[]> {
    return this.prisma.$queryRaw<RiskJob[]>`WITH ready AS (
 SELECT ies_id,beneficiary_id,period_id FROM public.risk_jobs WHERE available_at<=now()
 ORDER BY available_at LIMIT ${JOB_BATCH_SIZE} FOR UPDATE SKIP LOCKED
 ) UPDATE public.risk_jobs j SET available_at=now()+make_interval(secs=>${RETRY_SECONDS}::int)
 FROM ready WHERE (ready.ies_id,ready.beneficiary_id,ready.period_id)=(j.ies_id,j.beneficiary_id,j.period_id)
 RETURNING j.ies_id AS "iesId",j.period_id AS "periodId",j.beneficiary_id AS "beneficiaryId",j.revision::text`;
  }
  async finish(job: RiskJob, tx: Transaction) {
    // A source writer can hold this job while waiting for the student lock.
    // Let it publish the new revision instead of waiting on it here.
    await (tx as Client).$executeRaw`WITH finished AS (
 SELECT ies_id, beneficiary_id, period_id, revision FROM public.risk_jobs
 WHERE ies_id=${job.iesId} AND beneficiary_id=${job.beneficiaryId}
 AND period_id=${job.periodId} AND revision=${job.revision}::uuid
 FOR UPDATE SKIP LOCKED
 ) DELETE FROM public.risk_jobs j USING finished f
 WHERE (j.ies_id,j.beneficiary_id,j.period_id,j.revision)
 = (f.ies_id,f.beneficiary_id,f.period_id,f.revision)`;
  }
}
