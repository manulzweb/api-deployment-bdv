import { z } from 'zod';
import {
  AcademicStatus,
  BeneficiaryStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type {
  Prisma as TenantPrisma,
  Promotion as TenantPromotionRow,
  PromotionEvaluation as TenantPromotionEvaluationRow,
  PromotionException as TenantPromotionExceptionRow,
} from '../../../generated/prisma-tenant/client.js';
import type {
  EvaluatedPromotionRule,
  Promotion,
  PromotionEvaluation,
  PromotionEvaluationItem,
  PromotionException,
  PromotionExceptionItem,
  PromotionItem,
} from '../promotions.types.js';

export type TenantClient = TenantPrisma.TransactionClient;

const evaluatedPromotionRuleSchema = z.object({
  ruleId: z.string().nullable(),
  indicator: z.string(),
  operator: z.string(),
  expectedValue: z.union([z.number(), z.string(), z.boolean()]),
  actualValue: z.union([z.number(), z.string(), z.boolean()]).nullable(),
  blocking: z.boolean(),
  passed: z.boolean(),
  source: z.enum(['MODEL', 'GLOBAL', 'FALLBACK', 'TRACKING_CLOSURE']),
  message: z.string().optional(),
});

const evaluatedPromotionRuleArraySchema = z.array(evaluatedPromotionRuleSchema);

export interface ConsolidatedEvaluationSqlRow {
  ies_id: string;
  ies_name: string;
  id: string;
  beneficiary_id: string;
  period_id: string;
  tracking_record_id: string | null;
  current_semester: number;
  program_duration_semesters: number;
  computed_classification: string;
  effective_classification: string;
  evaluated_rules: unknown;
  manual_adjustment_reason: string | null;
  adjusted_by_id: string | null;
  adjusted_at: Date | null;
  evaluated_at: Date;
  updated_at: Date;
  beneficiary_name: string;
  document_number: string;
  beneficiary_status: string;
  program_id: string;
  program_name: string;
  period_code: string;
  period_start_date: Date;
  tracking_status: string | null;
  final_grade: string | number | null;
  normalized_grade: string | number | null;
  academic_status: string | null;
  failed_subjects: number | null;
  attendance_pct: string | number | null;
  english_passed: boolean | null;
  self_report_submitted: boolean;
  adjusted_by_name: string | null;
  exception_id: string | null;
  exception_status: string | null;
  exception_reason: string | null;
  exception_requested_by_id: string | null;
  exception_requested_at: Date | null;
  exception_reviewed_by_id: string | null;
  exception_reviewed_at: Date | null;
  exception_review_comment: string | null;
  promotion_id: string | null;
  promotion_result: string | null;
  promotion_previous_semester: number | null;
  promotion_new_semester: number | null;
  promotion_notes: string | null;
  promotion_registered_by_id: string | null;
  promotion_approved_by_id: string | null;
  promotion_created_at: Date | null;
}

export interface ConsolidatedExceptionSqlRow {
  ies_id: string;
  ies_name: string;
  id: string;
  evaluation_id: string;
  beneficiary_id: string;
  period_id: string;
  reason: string;
  status: string;
  requested_by_id: string;
  requested_at: Date;
  reviewed_by_id: string | null;
  reviewed_at: Date | null;
  review_comment: string | null;
  created_at: Date;
  updated_at: Date;
  beneficiary_name: string;
  document_number: string;
  program_id: string;
  program_name: string;
  period_code: string;
  current_semester: number;
  program_duration_semesters: number;
  computed_classification: string;
  effective_classification: string;
  requested_by_name: string | null;
  reviewed_by_name: string | null;
}

export interface ConsolidatedPromotionViewRow {
  ies_id: string;
  ies_name: string;
  id: string;
  beneficiary_id: string;
  period_id: string;
  tracking_record_id: string | null;
  previous_semester: number;
  new_semester: number;
  result: string;
  evaluated_rules: unknown;
  notes: string | null;
  registered_by_id: string;
  approved_by_id: string | null;
  created_at: Date;
  beneficiary_name: string;
  document_number: string;
  beneficiary_status: string;
  program_id: string;
  program_name: string;
  period_code: string;
  registered_by_name: string | null;
  approved_by_name: string | null;
}

export function decimalToNumber(
  value: { toNumber(): number } | string | number | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value);
  return value.toNumber();
}

function parseEvaluatedRules(value: unknown): EvaluatedPromotionRule[] {
  const parsed = evaluatedPromotionRuleArraySchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function toTenantJsonRules(
  rules: EvaluatedPromotionRule[],
): TenantPrisma.InputJsonValue {
  return rules.map((item) => ({
    ruleId: item.ruleId,
    indicator: item.indicator,
    operator: item.operator,
    expectedValue: item.expectedValue,
    actualValue: item.actualValue,
    blocking: item.blocking,
    passed: item.passed,
    source: item.source,
    ...(item.message !== undefined && { message: item.message }),
  }));
}

export function toPromotionEvaluation(
  iesId: string,
  row: TenantPromotionEvaluationRow,
): PromotionEvaluation {
  return {
    id: row.id,
    iesId,
    beneficiaryId: row.beneficiaryId,
    periodId: row.periodId,
    trackingRecordId: row.trackingRecordId,
    currentSemester: row.currentSemester,
    programDurationSemesters: row.programDurationSemesters,
    computedClassification:
      row.computedClassification as PromotionClassification,
    effectiveClassification:
      row.effectiveClassification as PromotionClassification,
    evaluatedRules: parseEvaluatedRules(row.evaluatedRules),
    manualAdjustmentReason: row.manualAdjustmentReason,
    adjustedById: row.adjustedById,
    adjustedAt: row.adjustedAt,
    evaluatedAt: row.evaluatedAt,
    updatedAt: row.updatedAt,
  };
}

export function toPromotionException(
  iesId: string,
  row: TenantPromotionExceptionRow,
): PromotionException {
  return {
    id: row.id,
    iesId,
    evaluationId: row.evaluationId,
    beneficiaryId: row.beneficiaryId,
    periodId: row.periodId,
    reason: row.reason,
    status: row.status as PromotionExceptionStatus,
    requestedById: row.requestedById,
    requestedAt: row.requestedAt,
    reviewedById: row.reviewedById,
    reviewedAt: row.reviewedAt,
    reviewComment: row.reviewComment,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toPromotion(iesId: string, row: TenantPromotionRow): Promotion {
  return {
    id: row.id,
    iesId,
    beneficiaryId: row.beneficiaryId,
    periodId: row.periodId,
    trackingRecordId: row.trackingRecordId,
    previousSemester: row.previousSemester,
    newSemester: row.newSemester,
    result: row.result as PromotionResult,
    evaluatedRules: parseEvaluatedRules(row.evaluatedRules),
    notes: row.notes,
    registeredById: row.registeredById,
    approvedById: row.approvedById,
    createdAt: row.createdAt,
  };
}

export function fromConsolidatedEvaluationRow(
  row: ConsolidatedEvaluationSqlRow,
): PromotionEvaluationItem {
  const beneficiaryStatus = row.beneficiary_status as BeneficiaryStatus;
  return {
    evaluation: {
      id: row.id,
      iesId: row.ies_id,
      beneficiaryId: row.beneficiary_id,
      periodId: row.period_id,
      trackingRecordId: row.tracking_record_id,
      currentSemester: row.current_semester,
      programDurationSemesters: row.program_duration_semesters,
      computedClassification:
        row.computed_classification as PromotionClassification,
      effectiveClassification:
        row.effective_classification as PromotionClassification,
      evaluatedRules: parseEvaluatedRules(row.evaluated_rules),
      manualAdjustmentReason: row.manual_adjustment_reason,
      adjustedById: row.adjusted_by_id,
      adjustedAt: row.adjusted_at,
      evaluatedAt: row.evaluated_at,
      updatedAt: row.updated_at,
    },
    iesName: row.ies_name,
    beneficiaryName: row.beneficiary_name,
    documentNumber: row.document_number,
    beneficiaryStatus,
    programId: row.program_id,
    programName: row.program_name,
    periodCode: row.period_code,
    trackingStatus:
      (row.tracking_status as TrackingRecordStatus | null) ?? null,
    finalGrade: decimalToNumber(row.final_grade),
    normalizedGrade: decimalToNumber(row.normalized_grade),
    academicStatus: (row.academic_status as AcademicStatus | null) ?? null,
    failedSubjects: row.failed_subjects,
    attendancePct: decimalToNumber(row.attendance_pct),
    englishPassed: row.english_passed,
    selfReportSubmitted: row.self_report_submitted,
    willGraduateIfPromoted:
      row.current_semester >= row.program_duration_semesters,
    adjustedByName: row.adjusted_by_name,
    exceptionRequest: row.exception_id
      ? {
          id: row.exception_id,
          status: row.exception_status as PromotionExceptionStatus,
          reason: row.exception_reason ?? '',
          requestedById: row.exception_requested_by_id ?? '',
          requestedAt: row.exception_requested_at ?? row.evaluated_at,
          reviewedById: row.exception_reviewed_by_id,
          reviewedAt: row.exception_reviewed_at,
          reviewComment: row.exception_review_comment,
        }
      : null,
    promotion: row.promotion_id
      ? {
          id: row.promotion_id,
          result: row.promotion_result as PromotionResult,
          previousSemester:
            row.promotion_previous_semester ?? row.current_semester,
          newSemester: row.promotion_new_semester ?? row.current_semester,
          notes: row.promotion_notes,
          registeredById: row.promotion_registered_by_id ?? '',
          approvedById: row.promotion_approved_by_id,
          createdAt: row.promotion_created_at ?? row.evaluated_at,
        }
      : null,
  };
}

export function fromConsolidatedExceptionRow(
  row: ConsolidatedExceptionSqlRow,
): PromotionExceptionItem {
  return {
    exception: {
      id: row.id,
      iesId: row.ies_id,
      evaluationId: row.evaluation_id,
      beneficiaryId: row.beneficiary_id,
      periodId: row.period_id,
      reason: row.reason,
      status: row.status as PromotionExceptionStatus,
      requestedById: row.requested_by_id,
      requestedAt: row.requested_at,
      reviewedById: row.reviewed_by_id,
      reviewedAt: row.reviewed_at,
      reviewComment: row.review_comment,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    iesName: row.ies_name,
    beneficiaryName: row.beneficiary_name,
    documentNumber: row.document_number,
    programId: row.program_id,
    programName: row.program_name,
    periodCode: row.period_code,
    currentSemester: row.current_semester,
    programDurationSemesters: row.program_duration_semesters,
    computedClassification:
      row.computed_classification as PromotionClassification,
    effectiveClassification:
      row.effective_classification as PromotionClassification,
    requestedByName: row.requested_by_name,
    reviewedByName: row.reviewed_by_name,
  };
}

export function fromConsolidatedPromotionViewRow(
  row: ConsolidatedPromotionViewRow,
): PromotionItem {
  const result = row.result as PromotionResult;
  const beneficiaryStatus = row.beneficiary_status as BeneficiaryStatus;
  return {
    promotion: {
      id: row.id,
      iesId: row.ies_id,
      beneficiaryId: row.beneficiary_id,
      periodId: row.period_id,
      trackingRecordId: row.tracking_record_id,
      previousSemester: row.previous_semester,
      newSemester: row.new_semester,
      result,
      evaluatedRules: parseEvaluatedRules(row.evaluated_rules),
      notes: row.notes,
      registeredById: row.registered_by_id,
      approvedById: row.approved_by_id,
      createdAt: row.created_at,
    },
    iesName: row.ies_name,
    beneficiaryName: row.beneficiary_name,
    documentNumber: row.document_number,
    beneficiaryStatus,
    programId: row.program_id,
    programName: row.program_name,
    periodCode: row.period_code,
    registeredByName: row.registered_by_name,
    approvedByName: row.approved_by_name,
    graduated:
      beneficiaryStatus === BeneficiaryStatus.GRADUATED &&
      (result === PromotionResult.PROMOTED ||
        result === PromotionResult.EXCEPTION_APPROVED) &&
      row.new_semester === row.previous_semester,
  };
}
