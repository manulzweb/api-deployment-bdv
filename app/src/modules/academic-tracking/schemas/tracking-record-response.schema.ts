import { z } from 'zod';
import {
  AverageType,
  CutoffGradeStatus,
  CutoffGradeType,
  EnglishMode,
  GradingModelType,
  MissingCutoffPolicy,
  Periodicity,
  SingleGradeMode,
  TrackingRecordStatus,
  TrackingWarningCode,
} from '../../../common/enums/index.js';
import { AuditAction } from '../../../generated/prisma/enums.js';
import { academicStatusViews } from '../academic-tracking.types.js';
import { pageResponseSchema } from '../../../common/schemas/page.schema.js';

const cutoffGradeResponseSchema = z.strictObject({
  id: z.string(),
  trackingRecordId: z.string(),
  componentId: z.string(),
  grade: z.number().nullable(),
  cumulativeGrade: z.number().nullable(),
  progressPct: z.number().nullable(),
  gradedOn: z.iso.date().nullable(),
  notGraded: z.boolean(),
  notGradedReason: z.string().nullable(),
  notes: z.string().nullable(),
  status: z.enum(CutoffGradeStatus),
  correctionReason: z.string().nullable(),
  registeredById: z.string().nullable(),
  submittedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

const englishRecordResponseSchema = z.strictObject({
  id: z.string(),
  trackingRecordId: z.string(),
  applies: z.boolean(),
  grade: z.number().nullable(),
  passed: z.boolean().nullable(),
  languageLevel: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

const trackingModelComponentResponseSchema = z.strictObject({
  id: z.string(),
  position: z.int(),
  name: z.string(),
  weightPct: z.number().nullable(),
  required: z.boolean(),
});

const trackingModelStructureResponseSchema = z.strictObject({
  modelId: z.string(),
  code: z.string(),
  name: z.string(),
  modelType: z.enum(GradingModelType),
  versionId: z.string(),
  version: z.int(),
  scaleMin: z.number(),
  scaleMax: z.number(),
  decimals: z.int(),
  passingGrade: z.number(),
  riskThreshold: z.number().nullable(),
  periodicity: z.enum(Periodicity),
  tracksAttendance: z.boolean(),
  minAttendancePct: z.number().nullable(),
  englishMode: z.enum(EnglishMode),
  englishPassingGrade: z.number().nullable(),
  tracksMerits: z.boolean(),
  tracksFailedSubjects: z.boolean(),
  maxFailedSubjects: z.int().nullable(),
  cutoffConfig: z
    .strictObject({
      gradeType: z.enum(CutoffGradeType),
      projectProgress: z.boolean().nullable(),
      missingCutoffPolicy: z.enum(MissingCutoffPolicy),
    })
    .nullable(),
  singleGradeConfig: z
    .strictObject({
      mode: z.enum(SingleGradeMode),
      averageType: z.enum(AverageType).nullable(),
    })
    .nullable(),
  components: z.array(trackingModelComponentResponseSchema),
});

const trackingRecordBaseResponseSchema = z.strictObject({
  id: z.string(),
  iesId: z.string(),
  beneficiaryId: z.string(),
  periodId: z.string(),
  programId: z.string(),
  semester: z.int(),
  versionId: z.string(),
  estimatedGrade: z.number().nullable(),
  finalGrade: z.number().nullable(),
  normalizedGrade: z.number().nullable(),
  academicStatus: z.enum(academicStatusViews),
  attendancePct: z.number().nullable(),
  failedSubjects: z.int().nullable(),
  merits: z.string().nullable(),
  observations: z.string().nullable(),
  recommendations: z.string().nullable(),
  returnComment: z.string().nullable(),
  status: z.enum(TrackingRecordStatus),
  closedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const trackingRecordDetailResponseSchema =
  trackingRecordBaseResponseSchema.extend({
    gradingModel: trackingModelStructureResponseSchema,
    cutoffGrades: z.array(cutoffGradeResponseSchema),
    englishRecord: englishRecordResponseSchema.nullable(),
  });

const trackingWarningResponseSchema = z.strictObject({
  code: z.enum(TrackingWarningCode),
  message: z.string(),
  componentId: z.string().optional(),
  previousGrade: z.number().optional(),
  currentGrade: z.number().optional(),
  drop: z.number().optional(),
});

export const trackingMutationResponseSchema = z.strictObject({
  trackingRecord: trackingRecordDetailResponseSchema,
  cutoffGrade: cutoffGradeResponseSchema.optional(),
  warnings: z.array(trackingWarningResponseSchema),
});

const consolidatedTrackingItemSchema = trackingRecordBaseResponseSchema.extend({
  beneficiaryName: z.string(),
  documentNumber: z.string(),
  periodCode: z.string(),
  programName: z.string(),
  components: z.array(trackingModelComponentResponseSchema),
  cutoffGrades: z.array(cutoffGradeResponseSchema),
  englishRecord: englishRecordResponseSchema.nullable(),
});

export const consolidatedTrackingListResponseSchema = pageResponseSchema(
  consolidatedTrackingItemSchema,
);

const cutoffHistorySnapshotResponseSchema = z.strictObject({
  grade: z.number().nullable(),
  cumulativeGrade: z.number().nullable(),
  progressPct: z.number().nullable(),
  gradedOn: z.string().nullable(),
  notGraded: z.boolean(),
  notGradedReason: z.string().nullable(),
  notes: z.string().nullable(),
  status: z.enum(CutoffGradeStatus),
  correctionReason: z.string().nullable(),
});

const cutoffGradeHistoryEntryResponseSchema = z.strictObject({
  id: z.string(),
  action: z.enum(AuditAction),
  changedById: z.string(),
  changedByName: z.string().nullable(),
  changedAt: z.iso.datetime(),
  reason: z.string().nullable(),
  previousValue: cutoffHistorySnapshotResponseSchema.nullable(),
  newValue: cutoffHistorySnapshotResponseSchema.nullable(),
});

export const cutoffGradeHistoryResponseSchema = z.strictObject({
  cutoffId: z.string(),
  entries: z.array(cutoffGradeHistoryEntryResponseSchema),
});
