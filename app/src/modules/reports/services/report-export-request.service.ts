import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { JobQueue } from '../../../common/ports/job-queue.js';
import { ReportDataDao } from '../dao/report-data.dao.js';
import { ReportExportDao } from '../dao/report-export.dao.js';
import type { ReportExport, ReportFilters } from '../reports.types.js';
import { reportJob } from '../rules/report-job.js';
import { ownerOf } from './report-owner.js';

/** Queues a report export inside the user scope (BDV-020, F12). */
@Injectable()
export class ReportExportRequestService {
  constructor(
    private readonly exports: ReportExportDao,
    private readonly data: ReportDataDao,
    private readonly queue: JobQueue,
  ) {}

  /**
   * Saves a PENDING export. An operator always gets its own IES; a foreign
   * IES or an unknown reference responds 404, and a second active export of
   * the same user responds 409.
   */
  async create(filters: ReportFilters, user: AuthUser): Promise<ReportExport> {
    if (user.scope.type === 'STUDENT') throw new ForbiddenException();
    if (
      user.scope.type === 'IES' &&
      filters.iesId &&
      filters.iesId !== user.scope.iesId
    ) {
      throw new NotFoundException();
    }
    const scoped =
      user.scope.type === 'IES'
        ? { ...filters, iesId: user.scope.iesId }
        : filters;
    if (!(await this.data.referencesExist(scoped))) {
      throw new NotFoundException();
    }

    const created = await this.exports.create(ownerOf(user), scoped);
    if (!created) {
      throw new ConflictException('A report is already pending.');
    }
    await this.queue.add([reportJob(created.id)]);
    return created;
  }
}
