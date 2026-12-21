import { Logger } from '@nestjs/common';
import {
  Prisma,
  EvidenceStatus,
  CutoffGradeStatus,
} from '../../../generated/prisma-tenant/client.js';
import type { RiskTarget } from '../risk.types.js';
import { ruleSchema, riskPolicySchema } from '../schemas/risk-policy.schema.js';

type Client = Prisma.TransactionClient;
const logger = new Logger('RiskSources');
const nullableNumber = (value: Prisma.Decimal | null) =>
  value === null ? null : value.toNumber();
const selectSheet = {
  versionId: true,
  estimatedGrade: true,
  finalGrade: true,
  normalizedGrade: true,
  attendancePct: true,
  failedSubjects: true,
  academicStatus: true,
  englishRecord: { select: { applies: true, passed: true } },
  wellbeingIndicators: {
    select: { dimension: true, indicator: true, value: true },
    orderBy: [{ indicator: 'asc' as const }, { cycle: 'desc' as const }],
    distinct: ['indicator' as const],
  },
  subjects: { select: { status: true } },
  _count: {
    select: {
      cutoffGrades: { where: { status: CutoffGradeStatus.SUBMITTED } },
    },
  },
} satisfies Prisma.TrackingRecordSelect;

function toAcademic(
  row: Prisma.TrackingRecordGetPayload<{ select: typeof selectSheet }> | null,
) {
  if (!row) return null;
  return {
    estimated: nullableNumber(row.estimatedGrade),
    final: nullableNumber(row.finalGrade),
    normalized: nullableNumber(row.normalizedGrade),
    attendance: nullableNumber(row.attendancePct),
    failed: row.failedSubjects,
    english: row.englishRecord?.applies ? row.englishRecord.passed : null,
    status: row.academicStatus,
    subjects: row.subjects.map((item) => item.status),
    indicators: row.wellbeingIndicators,
    cutoffs: row._count.cutoffGrades,
  };
}

async function findPlans(
  client: Client,
  { beneficiaryId, periodId }: RiskTarget,
) {
  const rows = await client.condonationPlan.findMany({
    where: { beneficiaryId, periodId },
    select: {
      status: true,
      intensityHours: true,
      rejectionCount: true,
      activities: {
        select: {
          committedHours: true,
          executions: { select: { hours: true } },
        },
      },
      _count: {
        select: {
          evidences: {
            where: { status: EvidenceStatus.ACCEPTED, beneficiaryId, periodId },
          },
        },
      },
    },
  });
  return rows.map((row) => ({
    status: row.status,
    committed:
      nullableNumber(row.intensityHours) ??
      row.activities.reduce((sum, a) => sum + a.committedHours.toNumber(), 0),
    completed: row.activities
      .flatMap((a) => a.executions)
      .reduce((sum, e) => sum + e.hours.toNumber(), 0),
    rejections: row.rejectionCount,
    approved: row._count.evidences,
  }));
}

async function readSettings(
  client: Client,
  iesId: string,
  versionId: string | null,
) {
  const policies = await client.$queryRaw<
    { scope: string; settings: unknown }[]
  >`
 SELECT scope,settings FROM public.risk_policies WHERE ies_id IS NULL OR ies_id=${iesId}`;
  const rules = await client.$queryRaw<
    { id: string; versionId: string | null }[]
  >`
 SELECT id, version_id AS "versionId", dimension::text, indicator, operator, value::float8,
 level::text,weight::float8 FROM public.risk_rules
 WHERE version_id IS NULL OR version_id=${versionId} ORDER BY id`;
  const [scale] = await client.$queryRaw<{ min: number; max: number }[]>`
 SELECT scale_min::float8 AS min,scale_max::float8 AS max FROM public.grading_model_versions WHERE id=${versionId}`;
  const parsed = rules.flatMap(({ id, versionId: version, ...row }) => {
    const result = ruleSchema.safeParse(row);
    if (result.success) return [{ version, rule: result.data }];
    // A rule edited outside the API must not stop the calculation.
    logger.warn(
      `Risk rule ${id} ignored: ${JSON.stringify(result.error.issues)}`,
    );
    return [];
  });
  return {
    scale: scale ?? null,
    globalPolicy: riskPolicySchema
      .optional()
      .parse(policies.find((p) => p.scope === 'global')?.settings),
    localPolicy: riskPolicySchema
      .optional()
      .parse(policies.find((p) => p.scope !== 'global')?.settings),
    globalRules: parsed.filter((r) => r.version === null).map((r) => r.rule),
    versionRules: parsed.filter((r) => r.version !== null).map((r) => r.rule),
  };
}

export async function readSources(client: Client, target: RiskTarget) {
  const { beneficiaryId, periodId, iesId } = target;
  const where = { beneficiaryId, periodId };
  const sheet = await client.trackingRecord.findUnique({
    where: { beneficiaryId_periodId: where },
    select: selectSheet,
  });
  const versionId = sheet?.versionId ?? null;
  const { scale, ...settings } = await readSettings(client, iesId, versionId);
  const report = await client.selfReport.findFirst({
    where,
    orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
    select: { trend: true },
  });
  const promotion = await client.promotion.findFirst({
    where,
    orderBy: { createdAt: 'desc' },
    select: { result: true },
  });
  const sources = {
    promotion: promotion?.result ?? null,
    academic: toAcademic(sheet),
    scale,
    report: report?.trend ?? null,
    interviews: await client.interview.count({ where }),
    plans: await findPlans(client, target),
  };
  return { sources, versionId, ...settings };
}
