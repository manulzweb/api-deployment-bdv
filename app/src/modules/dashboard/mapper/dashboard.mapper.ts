import { RiskDimension } from '../../../common/enums/index.js';
import type {
  CountRow,
  DashboardRows,
  DimensionRow,
  InstitutionRow,
  ProgramRow,
} from '../dashboard.types.js';
import type { DashboardAnalytics } from '../dashboard.schema.js';

/** Turns the aggregated rows into the figures of the response. */
export function toDashboardAnalytics(
  rows: DashboardRows,
  { forStudent = false } = {},
): DashboardAnalytics {
  const byStatus = toCounts(rows.statuses);
  const total = sum(byStatus);
  return {
    beneficiaries: { total, active: byStatus.ACTIVE ?? 0, byStatus },
    tracking: toTracking(rows),
    risk: toRisk(rows, total, forStudent),
    plans: toPlans(rows.plans, forStudent),
    byInstitution: rows.byInstitution.map(toInstitution),
    byProgram: rows.byProgram.map(toProgram),
  };
}

function toTracking({
  tracking: [figures],
  academic,
}: DashboardRows): DashboardAnalytics['tracking'] {
  const total = Number(figures?.total ?? 0);
  const closed = Number(figures?.closed ?? 0);
  const byAcademicStatus = toCounts(academic);
  return {
    total,
    closed,
    pending: total - closed,
    completionPct: total ? Math.round((closed / total) * 1000) / 10 : 0,
    normalizedGrade: figures?.normalized ?? null,
    attendancePct: figures?.attendance ?? null,
    passed: byAcademicStatus.PASSED ?? 0,
    atRisk: byAcademicStatus.AT_RISK ?? 0,
    failed: byAcademicStatus.FAILED ?? 0,
  };
}

/** Students never assessed count as without data, like those with NO_DATA. */
function toRisk(
  { risks, dimensions }: DashboardRows,
  beneficiaries: number,
  forStudent: boolean,
): DashboardAnalytics['risk'] {
  const byLevel = toCounts(risks);
  const noData = byLevel.NO_DATA ?? 0;
  return {
    high: byLevel.HIGH ?? 0,
    withoutData: Math.max(0, beneficiaries + noData - sum(byLevel)),
    byLevel,
    byDimension: groupByDimension(
      // Its level would tell the student that a plan was rejected (HU-15).
      forStudent
        ? dimensions.filter(
            (row) => row.dimension !== RiskDimension.CONDONATION,
          )
        : dimensions,
    ),
  };
}

function toPlans(
  plans: CountRow[],
  forStudent: boolean,
): DashboardAnalytics['plans'] {
  const byStatus = toCounts(plans);
  return {
    total: sum(byStatus),
    inProgress: byStatus.IN_PROGRESS ?? 0,
    // A student sees a rejected plan in review until the operator returns it.
    pendingReview:
      (byStatus.IN_REVIEW ?? 0) + (forStudent ? (byStatus.REJECTED ?? 0) : 0),
  };
}

function toInstitution(
  row: InstitutionRow,
): DashboardAnalytics['byInstitution'][number] {
  return {
    iesId: row.iesId,
    name: row.name,
    beneficiaries: Number(row.beneficiaries),
    highRisk: row.riskByLevel.HIGH ?? 0,
    riskByLevel: row.riskByLevel,
    pendingTracking: Number(row.pendingTracking),
  };
}

function toProgram(row: ProgramRow): DashboardAnalytics['byProgram'][number] {
  return {
    programId: row.programId,
    name: row.name,
    beneficiaries: Number(row.beneficiaries),
    highRisk: row.riskByLevel.HIGH ?? 0,
    riskByLevel: row.riskByLevel,
    pendingTracking: Number(row.pendingTracking),
  };
}

function groupByDimension(
  rows: DimensionRow[],
): Record<string, Record<string, number>> {
  const grouped: Record<string, Record<string, number>> = {};
  for (const { dimension, level, count } of rows)
    (grouped[dimension] ??= {})[level] = Number(count);
  return grouped;
}

/** Database counts arrive as bigint. */
function toCounts(rows: CountRow[]): Record<string, number> {
  return Object.fromEntries(rows.map(({ key, count }) => [key, Number(count)]));
}

function sum(counts: Record<string, number>): number {
  return Object.values(counts).reduce((total, count) => total + count, 0);
}
