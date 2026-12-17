import {
  AcademicStatus,
  BeneficiaryStatus,
  CutoffGradeStatus,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { Prisma as TenantPrisma } from '../../../generated/prisma-tenant/client.js';
import type {
  CutoffGrade,
  EnglishRecord,
  TrackingRecord,
} from '../academic-tracking.types.js';
import { dateToCalendarDate } from './calendar-date.js';
import type { TrackingRecordBundle } from './tracking-record.dao.js';

export type TenantClient = TenantPrisma.TransactionClient;

export type TrackingRecordWithChildren = TenantPrisma.TrackingRecordGetPayload<{
  include: { cutoffGrades: true; englishRecord: true };
}>;

export interface ConsolidatedViewRow {
  ies_id: string;
  id: string;
  beneficiary_id: string;
  period_id: string;
  program_id: string;
  semester: number;
  version_id: string;
  estimated_grade: string | number | null;
  final_grade: string | number | null;
  normalized_grade: string | number | null;
  academic_status: string | null;
  attendance_pct: string | number | null;
  failed_subjects: number | null;
  merits: string | null;
  observations: string | null;
  recommendations: string | null;
  return_comment: string | null;
  status: string;
  closed_at: Date | null;
  created_at: Date;
  updated_at: Date;
  beneficiary_name: string;
  document_number: string;
  period_code: string;
  program_name: string;
}

export interface ConsolidatedCutoffRow {
  id: string;
  tracking_record_id: string;
  component_id: string;
  grade: string | number | null;
  cumulative_grade: string | number | null;
  progress_pct: string | number | null;
  graded_on: Date | string | null;
  not_graded: boolean;
  not_graded_reason: string | null;
  notes: string | null;
  status: string;
  correction_reason: string | null;
  registered_by_id: string | null;
  submitted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface ConsolidatedEnglishRow {
  id: string;
  tracking_record_id: string;
  applies: boolean;
  grade: string | number | null;
  passed: boolean | null;
  language_level: string | null;
  created_at: Date;
  updated_at: Date;
}

export function decimalToNumber(
  value: { toNumber(): number } | string | number | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return Number(value);
  return value.toNumber();
}

export function toTrackingRecord(
  iesId: string,
  row: TenantPrisma.TrackingRecordGetPayload<object>,
): TrackingRecord {
  return {
    id: row.id,
    iesId,
    beneficiaryId: row.beneficiaryId,
    periodId: row.periodId,
    programId: row.programId,
    semester: row.semester,
    versionId: row.versionId,
    estimatedGrade: decimalToNumber(row.estimatedGrade),
    finalGrade: decimalToNumber(row.finalGrade),
    normalizedGrade: decimalToNumber(row.normalizedGrade),
    academicStatus: row.academicStatus
      ? (row.academicStatus as AcademicStatus)
      : null,
    attendancePct: decimalToNumber(row.attendancePct),
    failedSubjects: row.failedSubjects,
    merits: row.merits,
    observations: row.observations,
    recommendations: row.recommendations,
    returnComment: row.returnComment,
    status: row.status as TrackingRecordStatus,
    closedAt: row.closedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toCutoffGrade(
  row: TenantPrisma.CutoffGradeGetPayload<object>,
): CutoffGrade {
  return {
    id: row.id,
    trackingRecordId: row.trackingRecordId,
    componentId: row.componentId,
    grade: decimalToNumber(row.grade),
    cumulativeGrade: decimalToNumber(row.cumulativeGrade),
    progressPct: decimalToNumber(row.progressPct),
    gradedOn: row.gradedOn ? dateToCalendarDate(row.gradedOn) : null,
    notGraded: row.notGraded,
    notGradedReason: row.notGradedReason,
    notes: row.notes,
    status: row.status as CutoffGradeStatus,
    correctionReason: row.correctionReason,
    registeredById: row.registeredById,
    submittedAt: row.submittedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toEnglishRecord(
  row: TenantPrisma.EnglishRecordGetPayload<object>,
): EnglishRecord {
  return {
    id: row.id,
    trackingRecordId: row.trackingRecordId,
    applies: row.applies,
    grade: decimalToNumber(row.grade),
    passed: row.passed,
    languageLevel: row.languageLevel,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toBundle(
  iesId: string,
  row: TrackingRecordWithChildren,
): TrackingRecordBundle {
  return {
    record: toTrackingRecord(iesId, row),
    cutoffGrades: row.cutoffGrades.map(toCutoffGrade),
    englishRecord: row.englishRecord
      ? toEnglishRecord(row.englishRecord)
      : null,
  };
}

export function fromViewRecordRow(row: ConsolidatedViewRow): TrackingRecord {
  return {
    id: row.id,
    iesId: row.ies_id,
    beneficiaryId: row.beneficiary_id,
    periodId: row.period_id,
    programId: row.program_id,
    semester: row.semester,
    versionId: row.version_id,
    estimatedGrade: decimalToNumber(row.estimated_grade),
    finalGrade: decimalToNumber(row.final_grade),
    normalizedGrade: decimalToNumber(row.normalized_grade),
    academicStatus: row.academic_status
      ? (row.academic_status as AcademicStatus)
      : null,
    attendancePct: decimalToNumber(row.attendance_pct),
    failedSubjects: row.failed_subjects,
    merits: row.merits,
    observations: row.observations,
    recommendations: row.recommendations,
    returnComment: row.return_comment,
    status: row.status as TrackingRecordStatus,
    closedAt: row.closed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function fromViewCutoffRow(row: ConsolidatedCutoffRow): CutoffGrade {
  const gradedOn =
    row.graded_on instanceof Date
      ? dateToCalendarDate(row.graded_on)
      : row.graded_on;
  return {
    id: row.id,
    trackingRecordId: row.tracking_record_id,
    componentId: row.component_id,
    grade: decimalToNumber(row.grade),
    cumulativeGrade: decimalToNumber(row.cumulative_grade),
    progressPct: decimalToNumber(row.progress_pct),
    gradedOn,
    notGraded: row.not_graded,
    notGradedReason: row.not_graded_reason,
    notes: row.notes,
    status: row.status as CutoffGradeStatus,
    correctionReason: row.correction_reason,
    registeredById: row.registered_by_id,
    submittedAt: row.submitted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function fromViewEnglishRow(row: ConsolidatedEnglishRow): EnglishRecord {
  return {
    id: row.id,
    trackingRecordId: row.tracking_record_id,
    applies: row.applies,
    grade: decimalToNumber(row.grade),
    passed: row.passed,
    languageLevel: row.language_level,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toBeneficiaryStatus(status: string): BeneficiaryStatus {
  return status as BeneficiaryStatus;
}
