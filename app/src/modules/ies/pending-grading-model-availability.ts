import { GradingModelAvailability } from '../../common/ports/grading-model-availability.js';

/** Used when no module provides the grading models: no IES has one published. */
export class PendingGradingModelAvailability extends GradingModelAvailability {
  hasPublishedModel(): Promise<boolean> {
    return Promise.resolve(false);
  }
}
