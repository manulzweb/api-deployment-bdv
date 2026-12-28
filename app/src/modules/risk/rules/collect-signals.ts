import { AcademicStatus } from '../../../common/enums/index.js';
import {
  CondonationPlanStatus,
  PromotionResult,
  SelfReportTrend,
  SubjectStatus,
  WellbeingDimension,
} from '../../../generated/prisma-tenant/enums.js';
import type { Signals } from '../risk.types.js';

interface Plan {
  status: CondonationPlanStatus;
  committed: number;
  completed: number;
  rejections: number;
  approved: number;
}
export interface Sources {
  academic: {
    estimated: number | null;
    final: number | null;
    normalized: number | null;
    attendance: number | null;
    failed: number | null;
    english: boolean | null;
    status: string | null;
    subjects: string[];
    /** Submitted cutoffs: the point the trend is compared from. */
    cutoffs?: number;
    indicators: {
      dimension: WellbeingDimension;
      indicator: string;
      value: string;
    }[];
  } | null;
  scale: { min: number; max: number } | null;
  report: SelfReportTrend | null;
  /** Result of the latest promotion registered for the period. */
  promotion: PromotionResult | null;
  interviews: number;
  plans: Plan[];
}
const reportSeverity: Record<SelfReportTrend, number> = {
  VERY_POSITIVE: 0,
  POSITIVE: 1,
  NEUTRAL: 2,
  ON_ALERT: 3,
};
const planSeverity: Record<CondonationPlanStatus, number> = {
  DRAFT: 1,
  IN_REVIEW: 1,
  APPROVED: 0,
  REJECTED: 3,
  // Still a rejected plan until the Secretariat reviews it again.
  RETURNED: 3,
  CORRECTED: 3,
  IN_PROGRESS: 0,
  REPORT_SUBMITTED: 1,
  COMPLETED: 0,
  PARTIAL: 2,
  NOT_COMPLETED: 3,
  ANNULLED: 0,
};
/** Observations that open an alert whatever the overall level is. */
export function criticalReasons(signals: Signals): string[] {
  const reasons: string[] = [];
  if (signals.self_report === reportSeverity.ON_ALERT)
    reasons.push('Self-report is ON_ALERT.');
  if (signals.not_promoted === 1) reasons.push('Beneficiary was not promoted.');
  return reasons;
}
function put(signals: Signals, key: keyof Signals, value: number | null) {
  if (value !== null && Number.isFinite(value)) signals[key] = value;
}
function percent(value: number, total: number) {
  return Math.min(100, Math.max(0, Math.round((value * 10000) / total) / 100));
}
function academicSignals(signals: Signals, { academic: a, scale }: Sources) {
  if (!a) return;
  const grade = a.final ?? a.estimated;
  put(signals, 'grade', grade);
  put(signals, 'estimated_grade', a.estimated);
  put(signals, 'final_grade', a.final);
  put(signals, 'normalized_grade', a.normalized);
  if (a.normalized === null && grade !== null && scale && scale.max > scale.min)
    signals.normalized_grade = percent(
      grade - scale.min,
      scale.max - scale.min,
    );
  put(signals, 'attendance_pct', a.attendance);
  put(signals, 'failed_subjects', a.failed);
  if (a.english !== null) signals.english_passed = Number(a.english);
  if (a.status === AcademicStatus.FAILED) signals.failed = 1;
  if (a.status === AcademicStatus.AT_RISK) signals.at_risk = 1;
  const passed = a.subjects.filter((s) => s === SubjectStatus.PASSED).length;
  const failed = a.subjects.filter((s) => s === SubjectStatus.FAILED).length;
  if (passed + failed) signals.pass_rate = percent(passed, passed + failed);
}

function rating(raw: string) {
  const values: Record<string, number> = { LOW: 1, MEDIUM: 3, HIGH: 5 };
  const value = values[raw.toUpperCase()] ?? Number(raw);
  return Number.isFinite(value) && value >= 1 && value <= 5 ? value : null;
}
function wellbeingSignals(signals: Signals, sources: Sources) {
  if (sources.report) signals.self_report = reportSeverity[sources.report];
  if (sources.interviews) signals.interviews = sources.interviews;
  for (const row of sources.academic?.indicators ?? []) {
    const value = rating(row.value);
    if (value === null) continue;
    const key =
      row.dimension === WellbeingDimension.WELLBEING
        ? 'wellbeing'
        : 'life_project';
    signals[key] = Math.min(signals[key] ?? value, value);
    const name = row.indicator.toLowerCase();
    if (
      name === 'physical_health' ||
      name === 'emotional_social' ||
      name === 'goals_motivation' ||
      name === 'action_plan'
    )
      signals[name] = value;
  }
}
function planSignals(signals: Signals, plans: Plan[]) {
  if (!plans.length) return;
  signals.plan_status = Math.max(...plans.map((p) => planSeverity[p.status]));
  signals.rejections = Math.max(...plans.map((p) => p.rejections));
  // Assess hours and evidence only once the report is due for review.
  const submitted = plans.filter(
    (p) =>
      p.status === CondonationPlanStatus.REPORT_SUBMITTED ||
      p.status === CondonationPlanStatus.PARTIAL ||
      p.status === CondonationPlanStatus.COMPLETED ||
      p.status === CondonationPlanStatus.NOT_COMPLETED,
  );
  if (!submitted.length) return;
  signals.approved_evidence = Math.min(...submitted.map((p) => p.approved));
  const hours = submitted
    .filter((p) => p.committed > 0)
    .map((p) => percent(p.completed, p.committed));
  if (hours.length) signals.hours_pct = Math.min(...hours);
}

/** No free text, answers, medical observations or documents enter the engine. */
export function collectSignals(sources: Sources): Signals {
  const signals: Signals = {};
  academicSignals(signals, sources);
  wellbeingSignals(signals, sources);
  if (sources.promotion === PromotionResult.NOT_PROMOTED)
    signals.not_promoted = 1;
  planSignals(signals, sources.plans);
  return signals;
}
