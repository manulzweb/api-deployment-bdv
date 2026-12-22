import type { AuthUser } from '../../../common/decorators/auth-user.js';
import type { Page } from '../../../common/dto/page.js';
import { canViewWellbeingDetail } from '../../../common/guards/wellbeing-access.js';
import {
  ACADEMIC_STATUS_IN_PROGRESS,
  type ConsolidatedTrackingItem,
  type CutoffGrade,
  type CutoffGradeHistoryEntry,
  type EnglishRecord,
  type TrackingMutationResult,
  type TrackingRecord,
  type TrackingRecordDetail,
} from '../academic-tracking.types.js';
import type {
  ConsolidatedTrackingListResponseDto,
  CutoffGradeHistoryResponseDto,
  TrackingMutationResponseDto,
  TrackingRecordDetailResponseDto,
} from '../dto/tracking-record-response.dto.js';

/** Free-text notes about the student are restricted data (decision D-4). */
function toBaseResponse(
  record: TrackingRecord,
  viewer?: Pick<AuthUser, 'role'>,
) {
  const detailed = !viewer || canViewWellbeingDetail(viewer);
  return {
    id: record.id,
    iesId: record.iesId,
    beneficiaryId: record.beneficiaryId,
    periodId: record.periodId,
    programId: record.programId,
    semester: record.semester,
    versionId: record.versionId,
    estimatedGrade: record.estimatedGrade,
    finalGrade: record.finalGrade,
    normalizedGrade: record.normalizedGrade,
    academicStatus: record.academicStatus ?? ACADEMIC_STATUS_IN_PROGRESS,
    attendancePct: record.attendancePct,
    failedSubjects: record.failedSubjects,
    merits: record.merits,
    observations: detailed ? record.observations : null,
    recommendations: detailed ? record.recommendations : null,
    returnComment: record.returnComment,
    status: record.status,
    closedAt: record.closedAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toCutoffResponse(cutoff: CutoffGrade) {
  return {
    id: cutoff.id,
    trackingRecordId: cutoff.trackingRecordId,
    componentId: cutoff.componentId,
    grade: cutoff.grade,
    cumulativeGrade: cutoff.cumulativeGrade,
    progressPct: cutoff.progressPct,
    gradedOn: cutoff.gradedOn,
    notGraded: cutoff.notGraded,
    notGradedReason: cutoff.notGradedReason,
    notes: cutoff.notes,
    status: cutoff.status,
    correctionReason: cutoff.correctionReason,
    registeredById: cutoff.registeredById,
    submittedAt: cutoff.submittedAt?.toISOString() ?? null,
    createdAt: cutoff.createdAt.toISOString(),
    updatedAt: cutoff.updatedAt.toISOString(),
  };
}

function toEnglishResponse(english: EnglishRecord) {
  return {
    id: english.id,
    trackingRecordId: english.trackingRecordId,
    applies: english.applies,
    grade: english.grade,
    passed: english.passed,
    languageLevel: english.languageLevel,
    createdAt: english.createdAt.toISOString(),
    updatedAt: english.updatedAt.toISOString(),
  };
}

/** Maps tracking records, cutoff grades and consolidated rows to response DTOs. */
export const TrackingRecordMapper = {
  toDetailResponse(
    detail: TrackingRecordDetail,
    viewer?: Pick<AuthUser, 'role'>,
  ): TrackingRecordDetailResponseDto {
    const { record, model, version, cutoffGrades, englishRecord } = detail;
    return {
      ...toBaseResponse(record, viewer),
      gradingModel: {
        modelId: model.id,
        code: model.code,
        name: model.name,
        modelType: model.modelType,
        versionId: version.id,
        version: version.version,
        scaleMin: version.scaleMin,
        scaleMax: version.scaleMax,
        decimals: version.decimals,
        passingGrade: version.passingGrade,
        riskThreshold: version.riskThreshold,
        periodicity: version.periodicity,
        tracksAttendance: version.tracksAttendance,
        minAttendancePct: version.minAttendancePct,
        englishMode: version.englishMode,
        englishPassingGrade: version.englishPassingGrade,
        tracksMerits: version.tracksMerits,
        tracksFailedSubjects: version.tracksFailedSubjects,
        maxFailedSubjects: version.maxFailedSubjects,
        cutoffConfig: version.cutoffConfig && { ...version.cutoffConfig },
        singleGradeConfig: version.singleGradeConfig && {
          ...version.singleGradeConfig,
        },
        components: version.components.map((component) => ({ ...component })),
      },
      cutoffGrades: cutoffGrades.map(toCutoffResponse),
      englishRecord: englishRecord ? toEnglishResponse(englishRecord) : null,
    };
  },

  toMutationResponse(
    result: TrackingMutationResult,
  ): TrackingMutationResponseDto {
    return {
      trackingRecord: TrackingRecordMapper.toDetailResponse(result.detail),
      ...(result.cutoffGrade && {
        cutoffGrade: toCutoffResponse(result.cutoffGrade),
      }),
      warnings: result.warnings.map((warning) => ({ ...warning })),
    };
  },

  toConsolidatedPageResponse(
    { data, meta }: Page<ConsolidatedTrackingItem>,
    viewer?: Pick<AuthUser, 'role'>,
  ): ConsolidatedTrackingListResponseDto {
    return {
      data: data.map((item) => ({
        ...toBaseResponse(item.record, viewer),
        beneficiaryName: item.beneficiaryName,
        documentNumber: item.documentNumber,
        periodCode: item.periodCode,
        programName: item.programName,
        components: item.components.map((component) => ({ ...component })),
        cutoffGrades: item.cutoffGrades.map(toCutoffResponse),
        englishRecord: item.englishRecord
          ? toEnglishResponse(item.englishRecord)
          : null,
      })),
      meta,
    };
  },

  toCutoffHistoryResponse(
    cutoffId: string,
    entries: readonly CutoffGradeHistoryEntry[],
  ): CutoffGradeHistoryResponseDto {
    return {
      cutoffId,
      entries: entries.map((entry) => ({
        id: entry.id,
        action: entry.action,
        changedById: entry.changedById,
        changedByName: entry.changedByName,
        changedAt: entry.changedAt.toISOString(),
        reason: entry.reason,
        previousValue: entry.previousValue ? { ...entry.previousValue } : null,
        newValue: entry.newValue ? { ...entry.newValue } : null,
      })),
    };
  },
};
