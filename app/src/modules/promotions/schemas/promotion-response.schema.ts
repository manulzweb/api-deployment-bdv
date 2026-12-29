import { z } from 'zod';
import {
  AcademicStatus,
  BeneficiaryStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';

const evaluatedPromotionRuleResponseSchema = z.strictObject({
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

const exceptionSummaryResponseSchema = z.strictObject({
  id: z.string(),
  status: z.enum(PromotionExceptionStatus),
  reason: z.string(),
  requestedById: z.string(),
  requestedAt: z.iso.datetime(),
  reviewedById: z.string().nullable(),
  reviewedAt: z.iso.datetime().nullable(),
  reviewComment: z.string().nullable(),
});

const promotionSummaryResponseSchema = z.strictObject({
  id: z.string(),
  result: z.enum(PromotionResult),
  previousSemester: z.int(),
  newSemester: z.int(),
  notes: z.string().nullable(),
  registeredById: z.string(),
  approvedById: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const promotionEvaluationItemResponseSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  iesName: z.string(),
  beneficiaryId: z.string(),
  beneficiaryName: z.string(),
  documentNumber: z.string(),
  beneficiaryStatus: z.enum(BeneficiaryStatus),
  programId: z.string(),
  programName: z.string(),
  periodId: z.string(),
  periodCode: z.string(),
  trackingRecordId: z.string().nullable(),
  trackingStatus: z.enum(TrackingRecordStatus).nullable(),
  currentSemester: z.int(),
  programDurationSemesters: z.int(),
  willGraduateIfPromoted: z.boolean(),
  finalGrade: z.number().nullable(),
  normalizedGrade: z.number().nullable(),
  academicStatus: z.enum(AcademicStatus).nullable(),
  failedSubjects: z.int().nullable(),
  attendancePct: z.number().nullable(),
  englishPassed: z.boolean().nullable(),
  selfReportSubmitted: z.boolean(),
  computedClassification: z.enum(PromotionClassification),
  effectiveClassification: z.enum(PromotionClassification),
  evaluatedRules: z.array(evaluatedPromotionRuleResponseSchema),
  manualAdjustmentReason: z.string().nullable(),
  adjustedById: z.string().nullable(),
  adjustedByName: z.string().nullable(),
  adjustedAt: z.iso.datetime().nullable(),
  evaluatedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  exceptionRequest: exceptionSummaryResponseSchema.nullable(),
  promotion: promotionSummaryResponseSchema.nullable(),
});

export const promotionEvaluationListResponseSchema = pageResponseSchema(
  promotionEvaluationItemResponseSchema,
);

export const promotionEvaluationRunResponseSchema = z.strictObject({
  periodId: z.string(),
  iesId: z.string().nullable(),
  evaluatedCount: z.int(),
  skippedExecutedCount: z.int(),
  eligibleCount: z.int(),
  notEligibleCount: z.int(),
  requiresDecisionCount: z.int(),
  evaluations: z.array(promotionEvaluationItemResponseSchema),
});

export const promotionExceptionItemResponseSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  iesName: z.string(),
  evaluationId: z.string(),
  beneficiaryId: z.string(),
  beneficiaryName: z.string(),
  documentNumber: z.string(),
  programId: z.string(),
  programName: z.string(),
  periodId: z.string(),
  periodCode: z.string(),
  currentSemester: z.int(),
  programDurationSemesters: z.int(),
  computedClassification: z.enum(PromotionClassification),
  effectiveClassification: z.enum(PromotionClassification),
  reason: z.string(),
  status: z.enum(PromotionExceptionStatus),
  requestedById: z.string(),
  requestedByName: z.string().nullable(),
  requestedAt: z.iso.datetime(),
  reviewedById: z.string().nullable(),
  reviewedByName: z.string().nullable(),
  reviewedAt: z.iso.datetime().nullable(),
  reviewComment: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const promotionExceptionListResponseSchema = pageResponseSchema(
  promotionExceptionItemResponseSchema,
);

export const promotionItemResponseSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  iesName: z.string(),
  beneficiaryId: z.string(),
  beneficiaryName: z.string(),
  documentNumber: z.string(),
  beneficiaryStatus: z.enum(BeneficiaryStatus),
  programId: z.string(),
  programName: z.string(),
  periodId: z.string(),
  periodCode: z.string(),
  trackingRecordId: z.string().nullable(),
  previousSemester: z.int(),
  newSemester: z.int(),
  result: z.enum(PromotionResult),
  graduated: z.boolean(),
  evaluatedRules: z.array(evaluatedPromotionRuleResponseSchema),
  notes: z.string().nullable(),
  registeredById: z.string(),
  registeredByName: z.string().nullable(),
  approvedById: z.string().nullable(),
  approvedByName: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const promotionListResponseSchema = pageResponseSchema(
  promotionItemResponseSchema,
);

export const promotionExecutionResponseSchema = z.strictObject({
  periodId: z.string(),
  iesId: z.string().nullable(),
  targetPeriodId: z.string().nullable(),
  executedCount: z.int(),
  promotedCount: z.int(),
  notPromotedCount: z.int(),
  exceptionApprovedCount: z.int(),
  graduatedCount: z.int(),
  nextTrackingRecordsCreatedCount: z.int(),
  skippedAlreadyPromotedCount: z.int(),
  skippedPendingTrackingCount: z.int(),
  skippedPendingExceptionCount: z.int(),
  promotions: z.array(promotionItemResponseSchema),
});
