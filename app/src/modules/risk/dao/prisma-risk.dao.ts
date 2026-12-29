// cspell:words xact hashtextextended
import { Injectable } from '@nestjs/common';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  AlertType,
  BeneficiaryStatus,
  RiskDimension,
  RiskLevel,
  RiskTrend,
} from '../../../common/enums/index.js';
import { RISK_MAX_ATTEMPTS } from '../../../config/background-jobs.js';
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
import { latestOfPeriod } from '../rules/calculate-risk.js';
import type { RiskHistoryQuery } from '../dto/risk.dto.js';
type Client = Prisma.TransactionClient;
const JOB_BATCH_SIZE = 25;
const RETRY_SECONDS = 60;
const MAX_BACKOFF_SECONDS = 3600;
const ALERT_TYPE = AlertType.RISK_ESCALATION;
const RECOVERED_REASON = 'Overall risk decreased.';
const SUPERSEDED_REASON = 'Superseded by a later period.';
const SEVERITY: readonly string[] = Object.values(RiskLevel);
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
  // One row per cutoff of the current period, and the latest earlier one.
  const rows =
    await client.$queryRaw`SELECT s.id, s."beneficiaryId", s."periodId", s.dimension,
 s.level, s.trend, s.score, s."appliedRules", s."calculatedAt"
 FROM (
 SELECT DISTINCT ON(r.dimension::text, (r.period_id=current_period.id),
   CASE WHEN r.period_id=current_period.id THEN COALESCE(r.applied_rules->>'cutoffs','0') ELSE '' END)
 r.id,r.beneficiary_id AS "beneficiaryId", r.period_id AS "periodId",r.dimension::text AS dimension,
 r.level::text, r.trend::text, r.score::float8,r.applied_rules AS "appliedRules",r.calculated_at AS "calculatedAt",
 (r.period_id=current_period.id) AS is_current
 FROM ${Prisma.raw(`"${schema}"`)}.risk_assessments r
 JOIN public.academic_periods p ON p.id=r.period_id
 JOIN public.academic_periods current_period ON current_period.id=${periodId}
 WHERE r.beneficiary_id=${beneficiaryId} AND (r.period_id=current_period.id OR
   (p.start_date<current_period.start_date AND r.level<>'NO_DATA'))
 ORDER BY r.dimension::text,(r.period_id=current_period.id) DESC,
   CASE WHEN r.period_id=current_period.id THEN COALESCE(r.applied_rules->>'cutoffs','0') ELSE '' END,
   p.start_date DESC,r.calculated_at DESC,r.id DESC
 ) s
 ORDER BY s.dimension, s.is_current DESC, s."calculatedAt" DESC, s.id DESC`;
  return storedRow.array().parse(rows);
}

const criticalRules = z.object({ critical: z.array(z.string()).default([]) });

/** Critical reasons an overall assessment was stored with. */
function criticalOf(appliedRules: unknown): string[] {
  const parsed = criticalRules.safeParse(appliedRules);
  return parsed.success ? parsed.data.critical : [];
}

/**
 * True when someone closed the alert of this period and, since then, the risk
 * has neither recovered, climbed higher nor gained a critical reason:
 * recalculating must not reopen it.
 */
async function dismissedByPerson(
  client: Client,
  { beneficiaryId, periodId, level }: StoredAssessment,
  reasons: string[],
): Promise<boolean> {
  const latest = await client.alert.findFirst({
    where: {
      beneficiaryId,
      alertType: ALERT_TYPE,
      periodId,
    },
    orderBy: { createdAt: 'desc' },
    select: {
      closedAt: true,
      closingReason: true,
      riskAssessment: { select: { level: true, appliedRules: true } },
    },
  });
  if (!latest?.closedAt || !latest.riskAssessment) return false;
  if (
    latest.closingReason === RECOVERED_REASON ||
    latest.closingReason === SUPERSEDED_REASON
  )
    return false;
  if (SEVERITY.indexOf(level) > SEVERITY.indexOf(latest.riskAssessment.level))
    return false;
  const known = criticalOf(latest.riskAssessment.appliedRules);
  if (reasons.some((reason) => !known.includes(reason))) return false;
  const calm = await client.riskAssessment.findMany({
    where: {
      beneficiaryId,
      periodId,
      dimension: RiskDimension.OVERALL,
      level: { in: [RiskLevel.MINIMAL, RiskLevel.LOW] },
      calculatedAt: { gt: latest.closedAt },
    },
    select: { appliedRules: true },
  });
  // A low level with a critical observation is not a recovery.
  return !calm.some((row) => !criticalOf(row.appliedRules).length);
}

/**
 * Open risk alerts of the student, split by the period that raised them
 * compared with `periodId`.
 */
async function openAlerts(
  client: Client,
  beneficiaryId: string,
  periodId: string,
) {
  const open = await client.alert.findMany({
    where: {
      beneficiaryId,
      alertType: ALERT_TYPE,
      status: FollowUpStatus.OPEN,
    },
    select: {
      id: true,
      periodId: true,
      riskAssessment: { select: { level: true, appliedRules: true } },
    },
  });
  const others = open.flatMap((alert) =>
    alert.periodId && alert.periodId !== periodId ? [alert.periodId] : [],
  );
  const earlier = new Set<string>();
  if (others.length) {
    const rows = await client.$queryRaw<{ id: string }[]>`
      SELECT p.id FROM public.academic_periods p
      JOIN public.academic_periods c ON c.id=${periodId}
      WHERE p.start_date<c.start_date AND p.id IN (${Prisma.join(others)})`;
    for (const row of rows) earlier.add(row.id);
  }
  const ids = (matches: (period: string) => boolean) =>
    open.flatMap((alert) =>
      alert.periodId && matches(alert.periodId) ? [alert.id] : [],
    );
  return {
    current: open.find((alert) => alert.periodId === periodId),
    earlier: ids((period) => earlier.has(period)),
    later: ids((period) => period !== periodId && !earlier.has(period)),
  };
}

/** Closes alerts because of the assessment `row`, keeping their history. */
async function closeAlerts(
  client: Client,
  ids: string[],
  row: StoredAssessment,
  closingReason: string,
) {
  if (!ids.length) return;
  await client.alertHistory.createMany({
    data: ids.map((alertId) => ({
      alertId,
      riskAssessmentId: row.id,
      level: row.level,
      reason: closingReason,
    })),
  });
  await client.alert.updateMany({
    where: { id: { in: ids } },
    data: {
      status: FollowUpStatus.CLOSED,
      closedAt: row.calculatedAt,
      closingReason,
    },
  });
}

/** True when the alert has to be announced again: worse level or new cause. */
function escalates(
  previous: { level: string; appliedRules: unknown } | null,
  level: RiskLevel,
  reasons: string[],
): boolean {
  if (!previous) return true;
  const known = criticalOf(previous.appliedRules);
  return (
    SEVERITY.indexOf(level) > SEVERITY.indexOf(previous.level) ||
    reasons.some((reason) => !known.includes(reason))
  );
}

async function lockTarget(
  client: Client,
  target: RiskTarget & { revision?: string; includeClosed?: boolean },
) {
  const { periodId, iesId, beneficiaryId, revision } = target;
  const includeClosed = target.includeClosed ?? false;
  // Serialize the worker and synchronous writes, even before a sheet exists.
  await client.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${JSON.stringify([iesId, beneficiaryId])},0))`;
  const [row] = await client.$queryRaw<
    { id: string }[]
  >`SELECT p.id FROM public.academic_periods p
 JOIN public.beneficiary_index b ON b.ies_id=${iesId} AND b.beneficiary_id=${beneficiaryId}
 WHERE p.id=${periodId} AND (
   ${includeClosed}::boolean OR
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
    return latestOfPeriod(rows, target.periodId);
  }
  async historyPage(
    { iesId, beneficiaryId }: Omit<RiskTarget, 'periodId'>,
    query: RiskHistoryQuery,
    hidden: readonly RiskDimension[],
  ) {
    const client = await this.tenants.forIes(iesId);
    const where = {
      beneficiaryId,
      periodId: query.periodId,
      dimension: query.dimension,
      NOT: { dimension: { in: [...hidden] } },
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
  async statusOf(beneficiaryId: string, iesId: string) {
    const client = await this.tenants.forIes(iesId);
    const row = await client.beneficiary.findUnique({
      where: { id: beneficiaryId },
      select: { status: true },
    });
    return row ? z.enum(BeneficiaryStatus).parse(row.status) : null;
  }
  async load(
    target: RiskTarget & { includeClosed?: boolean },
    tx: Transaction,
  ) {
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
  async syncAlert(row: StoredAssessment, reasons: string[], tx: Transaction) {
    const client = tx as Client;
    const { beneficiaryId, periodId, level } = row;
    const open = await openAlerts(client, beneficiaryId, periodId);
    const active = open.current;
    const elevated = level === RiskLevel.HIGH || level === RiskLevel.MODERATE;
    if (!elevated && !reasons.length) {
      const recovered = active ? [active.id, ...open.earlier] : open.earlier;
      await closeAlerts(client, recovered, row, RECOVERED_REASON);
      return;
    }
    // A late final calculation of an old period must not duplicate the alert.
    if (open.later.length) return;
    await closeAlerts(client, open.earlier, row, SUPERSEDED_REASON);
    const reason = [`Overall risk is ${level}.`, ...reasons].join(' ');
    const entry = { riskAssessmentId: row.id, level, reason };
    const data = { riskAssessmentId: row.id, reason };
    if (active) {
      await client.alertHistory.create({
        data: { ...entry, alertId: active.id },
      });
      const renotify = escalates(active.riskAssessment, level, reasons);
      await client.alert.update({
        where: { id: active.id },
        data: { ...data, ...(renotify && { notifiedAt: null }) },
      });
      return;
    }
    if (await dismissedByPerson(client, row, reasons)) return;
    await client.alert.create({
      data: {
        ...data,
        beneficiaryId,
        periodId,
        alertType: ALERT_TYPE,
        history: { create: entry },
      },
    });
  }
  async pending(): Promise<RiskJob[]> {
    return this.prisma.$queryRaw<RiskJob[]>`WITH ready AS (
 SELECT ies_id,beneficiary_id,period_id FROM public.risk_jobs r
 WHERE available_at<=now() AND failed_at IS NULL
 AND NOT EXISTS (SELECT 1 FROM public.ies u
   WHERE u.id=r.ies_id AND u.schema_unavailable_since IS NOT NULL)
 ORDER BY available_at LIMIT ${JOB_BATCH_SIZE} FOR UPDATE SKIP LOCKED
 ) UPDATE public.risk_jobs j SET available_at=now()+make_interval(
 secs=>LEAST(${RETRY_SECONDS}::int*power(2,j.attempts),${MAX_BACKOFF_SECONDS}::int))
 FROM ready WHERE (ready.ies_id,ready.beneficiary_id,ready.period_id)=(j.ies_id,j.beneficiary_id,j.period_id)
 RETURNING j.ies_id AS "iesId",j.period_id AS "periodId",j.beneficiary_id AS "beneficiaryId",j.revision::text`;
  }
  async fail(job: RiskJob, error: string) {
    const [row] = await this.prisma.$queryRaw<{ attempts: number }[]>`
 UPDATE public.risk_jobs SET attempts=attempts+1, last_error=${error},
 failed_at=CASE WHEN attempts+1>=${RISK_MAX_ATTEMPTS}::int THEN now() END
 WHERE ies_id=${job.iesId} AND beneficiary_id=${job.beneficiaryId}
 AND period_id=${job.periodId} AND revision=${job.revision}::uuid
 RETURNING attempts`;
    return row?.attempts ?? null;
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
