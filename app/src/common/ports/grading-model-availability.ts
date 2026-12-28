import type { Transaction } from './transaction-runner.js';

/** Tells whether an IES has a published grading model in force. */
export abstract class GradingModelAvailability {
  abstract hasPublishedModel(iesId: string, tx?: Transaction): Promise<boolean>;
}
