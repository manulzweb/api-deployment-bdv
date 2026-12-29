import { Injectable } from '@nestjs/common';
import { RiskEvaluator } from '../../../common/ports/risk-evaluator.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { TrackingRecord } from '../academic-tracking.types.js';

/** Hands the academic figures of a record to the risk engine. */
@Injectable()
export class TrackingRiskService {
  constructor(private readonly riskEvaluator: RiskEvaluator) {}

  async evaluate(
    record: TrackingRecord,
    englishPassed: boolean | null,
    tx: Transaction,
  ): Promise<void> {
    await this.riskEvaluator.evaluateAcademicRisk(
      {
        iesId: record.iesId,
        trackingRecordId: record.id,
        beneficiaryId: record.beneficiaryId,
        periodId: record.periodId,
        estimatedGrade: record.estimatedGrade,
        finalGrade: record.finalGrade,
        normalizedGrade: record.normalizedGrade,
        academicStatus: record.academicStatus,
        attendancePct: record.attendancePct,
        failedSubjects: record.failedSubjects,
        englishPassed,
        versionId: record.versionId,
      },
      tx,
    );
  }
}
