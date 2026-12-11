import { Injectable } from '@nestjs/common';
import type { Transaction } from '../../common/persistence/transaction-runner.js';

export abstract class GradingModelAvailability {
  abstract hasPublishedModel(iesId: string, tx?: Transaction): Promise<boolean>;
}

/** No IES has a published model until HU-03 provides the grading models. */
@Injectable()
export class PendingGradingModelAvailability extends GradingModelAvailability {
  hasPublishedModel(): Promise<boolean> {
    return Promise.resolve(false);
  }
}
