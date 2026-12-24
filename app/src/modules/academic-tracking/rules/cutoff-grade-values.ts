import type { CutoffGradeStatus } from '../../../common/enums/index.js';
import type { CalendarDate, CutoffGrade } from '../academic-tracking.types.js';
import type { UpsertCutoffGradeParams } from '../dao/tracking-record.dao.js';
import type { CorrectCutoffGradeDto } from '../dto/correct-cutoff-grade.dto.js';
import type {
  CutoffInputValues,
  ValidatedCutoffValues,
} from './tracking-validation.rules.js';

interface CutoffPayloadParams {
  recordId: string;
  componentId: string;
  validated: ValidatedCutoffValues;
  gradedOn: CalendarDate | null;
  notGradedReason: string | null;
  notes: string | null;
  status: CutoffGradeStatus;
  userId: string;
  submittedAt: Date | null;
}

/** The values to store for a validated cutoff. */
export function buildCutoffFields(
  params: CutoffPayloadParams,
): UpsertCutoffGradeParams {
  return {
    trackingRecordId: params.recordId,
    componentId: params.componentId,
    grade: params.validated.grade,
    cumulativeGrade: params.validated.cumulativeGrade,
    progressPct: params.validated.progressPct,
    gradedOn: params.gradedOn,
    notGraded: params.validated.notGraded,
    notGradedReason: params.validated.notGraded ? params.notGradedReason : null,
    notes: params.notes,
    status: params.status,
    registeredById: params.userId,
    submittedAt: params.submittedAt,
  };
}

/** The cutoff as it would be once stored, to calculate before writing. */
export function buildPreviewCutoff(
  previous: CutoffGrade | undefined,
  fields: UpsertCutoffGradeParams,
): CutoffGrade {
  const now = new Date();
  return {
    id: previous?.id ?? 'preview-cutoff',
    trackingRecordId: fields.trackingRecordId,
    componentId: fields.componentId,
    grade: fields.grade,
    cumulativeGrade: fields.cumulativeGrade,
    progressPct: fields.progressPct,
    gradedOn: fields.gradedOn,
    notGraded: fields.notGraded,
    notGradedReason: fields.notGradedReason,
    notes: fields.notes,
    status: fields.status,
    correctionReason: previous?.correctionReason ?? null,
    registeredById: fields.registeredById,
    submittedAt: fields.submittedAt,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
  };
}

/** The cutoffs with `saved` in place of its earlier value. */
export function mergeCutoff(
  cutoffs: readonly CutoffGrade[],
  saved: CutoffGrade,
): CutoffGrade[] {
  return [...cutoffs.filter((item) => item.id !== saved.id), saved];
}

/** What the correction leaves: omitted fields keep the stored value. */
export function mergeCorrectionInput(
  existing: CutoffGrade,
  dto: CorrectCutoffGradeDto,
): CutoffInputValues {
  const hasNewGrade =
    (dto.grade !== undefined && dto.grade !== null) ||
    (dto.cumulativeGrade !== undefined && dto.cumulativeGrade !== null);
  const notGraded = dto.notGraded ?? (hasNewGrade ? false : existing.notGraded);

  return {
    componentId: existing.componentId,
    grade: pickCorrectedValue(dto.grade, existing.grade, notGraded),
    cumulativeGrade: pickCorrectedValue(
      dto.cumulativeGrade,
      existing.cumulativeGrade,
      notGraded,
    ),
    progressPct: pickCorrectedValue(
      dto.progressPct,
      existing.progressPct,
      notGraded,
    ),
    gradedOn: dto.gradedOn !== undefined ? dto.gradedOn : existing.gradedOn,
    notGraded,
    notGradedReason:
      dto.notGradedReason !== undefined
        ? dto.notGradedReason
        : existing.notGradedReason,
    notes: dto.notes !== undefined ? dto.notes : existing.notes,
    observations: dto.observations,
    submit: true,
  };
}

function pickCorrectedValue<T>(
  incoming: T | null | undefined,
  existingValue: T | null,
  notGraded: boolean,
): T | null {
  if (incoming !== undefined) return incoming;
  return notGraded ? null : existingValue;
}
