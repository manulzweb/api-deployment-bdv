import type { AcademicStatus } from '../enums/index.js';
import type { Transaction } from './transaction-runner.js';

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
 */
export abstract class RiskEvaluator {
  abstract evaluateAcademicRisk(
    request: RiskEvaluationRequest,
    tx?: Transaction,
  ): Promise<void>;
}
