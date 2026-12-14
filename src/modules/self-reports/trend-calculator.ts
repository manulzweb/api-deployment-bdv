import { Injectable, NotImplementedException } from '@nestjs/common';
import type {
  SelfReportAnswer,
  SelfReportForm,
  SelfReportTrend,
} from './self-reports.types.js';

/** Turns the answers of a form version into the general trend (F8.3). */
export abstract class SelfReportTrendCalculator {
  abstract calculate(
    form: SelfReportForm,
    answers: SelfReportAnswer[],
  ): SelfReportTrend;
}

/**
 * Bound until the formula, weights and thresholds are approved: answers 501
 * instead of storing a trend nobody defined.
 */
@Injectable()
export class PendingSelfReportTrendCalculator extends SelfReportTrendCalculator {
  calculate(): SelfReportTrend {
    throw new NotImplementedException(
      'The self-report trend formula is not defined yet.',
    );
  }
}
