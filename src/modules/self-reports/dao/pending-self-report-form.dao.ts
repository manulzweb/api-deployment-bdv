import { Injectable, NotImplementedException } from '@nestjs/common';
import type { SelfReportForm } from '../self-reports.types.js';
import { SelfReportFormDao } from './self-report-form.dao.js';

/**
 * Bound until a DAO may use PrismaService: today scripts/check-structure.sh
 * forbids DAOs to import any `.service.js`, the Prisma client included.
 */
@Injectable()
export class PendingSelfReportFormDao extends SelfReportFormDao {
  findActive(): Promise<SelfReportForm[]> {
    return Promise.reject(
      new NotImplementedException(
        'Self-report form persistence is not implemented yet.',
      ),
    );
  }
}
