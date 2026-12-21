import { Injectable } from '@nestjs/common';
import { SelfReportDao } from '../dao/self-report.dao.js';

/** Exposes period self-report completion status to other domain modules. */
@Injectable()
export class SelfReportCompletionService {
  constructor(private readonly reports: SelfReportDao) {}

  findSubmittedBeneficiaryIdsForPeriod(
    iesId: string,
    periodId: string,
  ): Promise<Set<string>> {
    return this.reports.findSubmittedBeneficiaryIdsForPeriod(iesId, periodId);
  }
}
