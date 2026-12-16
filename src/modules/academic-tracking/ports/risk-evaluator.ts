import { Injectable } from '@nestjs/common';
import type { AcademicStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';

export interface RiskEvaluationRequest {
  iesId: string;
  trackingRecordId: string;
  beneficiaryId: string;
  periodId: string;
  estimatedGrade: number | null;
  finalGrade: number | null;
  normalizedGrade: number | null;
  academicStatus: AcademicStatus | null;
  attendancePct: number | null;
  failedSubjects: number | null;
  englishPassed: boolean | null;
  versionId: string;
}

/**
 * Port for evaluating academic risk when a tracking record changes.
 * Phase 8 (`risk-engine`) will replace the default no-op adapter.
 */
export abstract class RiskEvaluator {
  abstract evaluateAcademicRisk(
    request: RiskEvaluationRequest,
    tx?: Transaction,
  ): Promise<void>;
}

/** Default no-op adapter until the risk engine module is implemented. */
@Injectable()
export class PendingRiskEvaluator extends RiskEvaluator {
  async evaluateAcademicRisk(): Promise<void> {
    // Deliberately left as no-op until Phase 8 risk-engine is integrated.
  }
}
