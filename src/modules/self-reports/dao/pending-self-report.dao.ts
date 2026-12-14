import { Injectable, NotImplementedException } from '@nestjs/common';
import type { SelfReport, SelfReportSummary } from '../self-reports.types.js';
import { SelfReportDao } from './self-report.dao.js';

/**
 * Bound while the IES schemas have no shared Prisma client: every operation
 * answers 501 instead of pretending to store or find reports.
 */
@Injectable()
export class PendingSelfReportDao extends SelfReportDao {
  findByWindow(): Promise<SelfReport | null> {
    return this.notImplemented();
  }

  create(): Promise<SelfReport> {
    return this.notImplemented();
  }

  findById(): Promise<SelfReport | null> {
    return this.notImplemented();
  }

  findAll(): Promise<{ data: SelfReportSummary[]; total: number }> {
    return this.notImplemented();
  }

  private notImplemented(): Promise<never> {
    return Promise.reject(
      new NotImplementedException(
        'Self-report persistence is not implemented yet.',
      ),
    );
  }
}
