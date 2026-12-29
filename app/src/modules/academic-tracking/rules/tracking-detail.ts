import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import type {
  CutoffGrade,
  TrackingRecordDetail,
} from '../academic-tracking.types.js';
import type { TrackingRecordBundle } from '../dao/tracking-record.dao.js';

/** The record together with the model that grades it. */
export function buildTrackingDetail(
  bundle: TrackingRecordBundle,
  { model, version }: { model: GradingModel; version: GradingModelVersion },
): TrackingRecordDetail {
  return {
    record: bundle.record,
    model,
    version,
    cutoffGrades: sortCutoffsByVersion(bundle.cutoffGrades, version),
    englishRecord: bundle.englishRecord,
  };
}

/** Orders cutoff entries by their configured model component position. */
export function sortCutoffsByVersion(
  cutoffs: readonly CutoffGrade[],
  version: GradingModelVersion,
): CutoffGrade[] {
  const positions = new Map(
    version.components.map((component) => [component.id, component.position]),
  );
  return [...cutoffs].sort(
    (a, b) =>
      (positions.get(a.componentId) ?? 0) - (positions.get(b.componentId) ?? 0),
  );
}
