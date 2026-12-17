import type { BaseEntity } from '../../common/entities/base.entity.js';
import {
  AcademicStatus,
  TrackingWarningCode,
  type CutoffGradeStatus,
  type TrackingRecordStatus,
} from '../../common/enums/index.js';
import type { AuditAction } from '../../generated/prisma/enums.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../grading-models/grading-models.types.js';

/**
 * Academic status the API shows: the stored one, or "En curso" while the
 * record has no final grade and no risk (the database keeps it as NULL).
 */
export const ACADEMIC_STATUS_IN_PROGRESS = 'IN_PROGRESS' as const;
export const academicStatusViews = [
  ...Object.values(AcademicStatus),
  ACADEMIC_STATUS_IN_PROGRESS,
] as const;
export type AcademicStatusView =
  AcademicStatus | typeof ACADEMIC_STATUS_IN_PROGRESS;

/** Calendar day without time or time zone (`YYYY-MM-DD`). */
export type CalendarDate = string;

/** Tracking record ("ficha de seguimiento") of one beneficiary in one period. */
export interface TrackingRecord extends BaseEntity {
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  programId: string;
  semester: number;
  versionId: string;
  estimatedGrade: number | null;
  finalGrade: number | null;
  normalizedGrade: number | null;
  academicStatus: AcademicStatus | null;
  attendancePct: number | null;
  failedSubjects: number | null;
  merits: string | null;
  observations: string | null;
  recommendations: string | null;
  returnComment: string | null;
  status: TrackingRecordStatus;
  closedAt: Date | null;
}

/** Grade entry for a component (cutoff or single grade) of a tracking record. */
export interface CutoffGrade extends BaseEntity {
  trackingRecordId: string;
  componentId: string;
  grade: number | null;
  cumulativeGrade: number | null;
  progressPct: number | null;
  gradedOn: CalendarDate | null;
  notGraded: boolean;
  notGradedReason: string | null;
  notes: string | null;
  status: CutoffGradeStatus;
  correctionReason: string | null;
  registeredById: string | null;
  submittedAt: Date | null;
}

/** Independent English compliance record linked to a tracking record. */
export interface EnglishRecord extends BaseEntity {
  trackingRecordId: string;
  applies: boolean;
  grade: number | null;
  passed: boolean | null;
  languageLevel: string | null;
}

/** Non-blocking quality warning returned after saving grades or metrics. */
export interface TrackingWarning {
  code: TrackingWarningCode;
  message: string;
  componentId?: string;
  previousGrade?: number;
  currentGrade?: number;
  drop?: number;
}

/** Snapshot of cutoff grade values stored in the audit history. */
export interface CutoffGradeHistorySnapshot {
  grade: number | null;
  cumulativeGrade: number | null;
  progressPct: number | null;
  gradedOn: CalendarDate | null;
  notGraded: boolean;
  notGradedReason: string | null;
  notes: string | null;
  status: CutoffGradeStatus;
  correctionReason: string | null;
}

/** Chronological audit history entry for a cutoff grade (F4 #7, section 13). */
export interface CutoffGradeHistoryEntry {
  id: string;
  action: AuditAction;
  changedById: string;
  changedByName: string | null;
  changedAt: Date;
  reason: string | null;
  previousValue: CutoffGradeHistorySnapshot | null;
  newValue: CutoffGradeHistorySnapshot | null;
}

/** Tracking record enriched with its grading model structure and child rows. */
export interface TrackingRecordDetail {
  record: TrackingRecord;
  model: GradingModel;
  version: GradingModelVersion;
  cutoffGrades: CutoffGrade[];
  englishRecord: EnglishRecord | null;
}

/** Result returned by grade/metric/status mutations. */
export interface TrackingMutationResult {
  detail: TrackingRecordDetail;
  cutoffGrade?: CutoffGrade;
  warnings: TrackingWarning[];
}

/** Consolidated row for a student and period across IES. */
export interface ConsolidatedTrackingItem {
  record: TrackingRecord;
  beneficiaryName: string;
  documentNumber: string;
  periodCode: string;
  programName: string;
  components: GradingModelVersion['components'];
  cutoffGrades: CutoffGrade[];
  englishRecord: EnglishRecord | null;
}

export const TRACKING_RECORD_AUDIT_ENTITY = 'tracking_records';
export const CUTOFF_GRADE_AUDIT_ENTITY = 'cutoff_grades';
export const ENGLISH_RECORD_AUDIT_ENTITY = 'english_records';

export const TRACKING_RECORD_UPDATED_EVENT = 'tracking-record.updated';
export const TRACKING_RECORD_STATUS_CHANGED_EVENT =
  'tracking-record.status-changed';

export interface TrackingRecordUpdatedEvent {
  trackingRecordId: string;
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  estimatedGrade: number | null;
  finalGrade: number | null;
  normalizedGrade: number | null;
  academicStatus: AcademicStatus | null;
  userId: string;
}

export interface TrackingRecordStatusChangedEvent {
  trackingRecordId: string;
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  previousStatus: TrackingRecordStatus;
  newStatus: TrackingRecordStatus;
  reason: string | null;
  userId: string;
}
