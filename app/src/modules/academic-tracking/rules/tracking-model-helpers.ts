import {
  CutoffGradeType,
  GradingModelType,
} from '../../../common/enums/index.js';
import type {
  GradingModel,
  GradingModelVersion,
} from '../../grading-models/grading-models.types.js';
import type { CutoffGrade } from '../academic-tracking.types.js';

/** True when cutoffs store accumulated values rather than independent partials. */
export function usesCumulativeGrade(
  model: GradingModel,
  version: GradingModelVersion,
): boolean {
  if (model.modelType !== GradingModelType.CUTOFFS) return false;
  const gradeType = version.cutoffConfig?.gradeType;
  return (
    gradeType === CutoffGradeType.CUMULATIVE ||
    gradeType === CutoffGradeType.PROGRESS
  );
}

/** Picks `cumulativeGrade` or `grade` according to the model configuration. */
export function pickEntryGradeValue(
  model: GradingModel,
  version: GradingModelVersion,
  entry: Pick<CutoffGrade, 'grade' | 'cumulativeGrade'>,
): number | null {
  return usesCumulativeGrade(model, version)
    ? (entry.cumulativeGrade ?? entry.grade)
    : (entry.grade ?? entry.cumulativeGrade);
}
