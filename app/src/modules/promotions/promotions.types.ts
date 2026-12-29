import type { BaseEntity } from '../../common/entities/base.entity.js';
import type {
  AcademicStatus,
  BeneficiaryStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  TrackingRecordStatus,
} from '../../common/enums/index.js';

export const PROMOTION_EVALUATION_AUDIT_ENTITY = 'promotion_evaluation';
export const PROMOTION_EXCEPTION_AUDIT_ENTITY = 'promotion_exception';
export const PROMOTION_AUDIT_ENTITY = 'promotion';

export type PromotionRuleSource =
  'MODEL' | 'GLOBAL' | 'FALLBACK' | 'TRACKING_CLOSURE';

/** Snapshot of one rule checked when evaluating or executing a promotion. */
export interface EvaluatedPromotionRule {
  ruleId: string | null;
  indicator: string;
  operator: string;
  expectedValue: number | string | boolean;
  actualValue: number | string | boolean | null;
  blocking: boolean;
  passed: boolean;
  source: PromotionRuleSource;
  message?: string;
}

/** Pre-execution promotion evaluation for one active beneficiary in a closed period. */
export interface PromotionEvaluation {
  id: string;
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  trackingRecordId: string | null;
  currentSemester: number;
  programDurationSemesters: number;
  computedClassification: PromotionClassification;
  effectiveClassification: PromotionClassification;
  evaluatedRules: EvaluatedPromotionRule[];
  manualAdjustmentReason: string | null;
  adjustedById: string | null;
  adjustedAt: Date | null;
  evaluatedAt: Date;
  updatedAt: Date;
}

/** Exception request submitted for a beneficiary who needs administrator approval. */
export interface PromotionException extends BaseEntity {
  iesId: string;
  evaluationId: string;
  beneficiaryId: string;
  periodId: string;
  reason: string;
  status: PromotionExceptionStatus;
  requestedById: string;
  requestedAt: Date;
  reviewedById: string | null;
  reviewedAt: Date | null;
  reviewComment: string | null;
}

/** Executed promotion outcome for one beneficiary in one academic period. */
export interface Promotion {
  id: string;
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  trackingRecordId: string | null;
  previousSemester: number;
  newSemester: number;
  result: PromotionResult;
  evaluatedRules: EvaluatedPromotionRule[];
  notes: string | null;
  registeredById: string;
  approvedById: string | null;
  createdAt: Date;
}

interface PromotionExceptionSummary {
  id: string;
  status: PromotionExceptionStatus;
  reason: string;
  requestedById: string;
  requestedAt: Date;
  reviewedById: string | null;
  reviewedAt: Date | null;
  reviewComment: string | null;
}

interface PromotionSummary {
  id: string;
  result: PromotionResult;
  previousSemester: number;
  newSemester: number;
  notes: string | null;
  registeredById: string;
  approvedById: string | null;
  createdAt: Date;
}

/** Consolidated promotion evaluation row with academic context for listing/review. */
export interface PromotionEvaluationItem {
  evaluation: PromotionEvaluation;
  iesName: string;
  beneficiaryName: string;
  documentNumber: string;
  beneficiaryStatus: BeneficiaryStatus;
  programId: string;
  programName: string;
  periodCode: string;
  trackingStatus: TrackingRecordStatus | null;
  finalGrade: number | null;
  normalizedGrade: number | null;
  academicStatus: AcademicStatus | null;
  failedSubjects: number | null;
  attendancePct: number | null;
  englishPassed: boolean | null;
  selfReportSubmitted: boolean;
  willGraduateIfPromoted: boolean;
  adjustedByName: string | null;
  exceptionRequest: PromotionExceptionSummary | null;
  promotion: PromotionSummary | null;
}

/** Consolidated exception request row enriched with beneficiary and evaluation metadata. */
export interface PromotionExceptionItem {
  exception: PromotionException;
  iesName: string;
  beneficiaryName: string;
  documentNumber: string;
  programId: string;
  programName: string;
  periodCode: string;
  currentSemester: number;
  programDurationSemesters: number;
  computedClassification: PromotionClassification;
  effectiveClassification: PromotionClassification;
  requestedByName: string | null;
  reviewedByName: string | null;
}

/** Consolidated promotion history row enriched with beneficiary, program, and actors. */
export interface PromotionItem {
  promotion: Promotion;
  iesName: string;
  beneficiaryName: string;
  documentNumber: string;
  beneficiaryStatus: BeneficiaryStatus;
  programId: string;
  programName: string;
  periodCode: string;
  registeredByName: string | null;
  approvedByName: string | null;
  graduated: boolean;
}

export interface PromotionEvaluationRunResult {
  periodId: string;
  iesId: string | null;
  evaluatedCount: number;
  skippedExecutedCount: number;
  eligibleCount: number;
  notEligibleCount: number;
  requiresDecisionCount: number;
  evaluations: PromotionEvaluationItem[];
}

export interface PromotionBatchExecutionResult {
  periodId: string;
  iesId: string | null;
  targetPeriodId: string | null;
  executedCount: number;
  promotedCount: number;
  notPromotedCount: number;
  exceptionApprovedCount: number;
  graduatedCount: number;
  nextTrackingRecordsCreatedCount: number;
  skippedAlreadyPromotedCount: number;
  skippedPendingTrackingCount: number;
  skippedPendingExceptionCount: number;
  promotions: PromotionItem[];
}
