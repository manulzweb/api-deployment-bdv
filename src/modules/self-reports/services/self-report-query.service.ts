import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { toPage } from '../../../common/utils/to-page.js';
import { ScopeService } from '../../auth/index.js';
import {
  SelfReportDao,
  type SelfReportFilters,
} from '../dao/self-report.dao.js';
import type { SelfReportQueryDto } from '../dto/self-report-query.dto.js';
import { withVisibleAnswers } from '../rules/answer-visibility.js';
import { isOwnReport, studentIdentityOf } from '../rules/student-identity.js';
import type {
  SelfReportSummary,
  SelfReportView,
} from '../self-reports.types.js';
import { readStoredReport } from './stored-report.js';

/** Queries of section F8.5, always inside the user's scope. */
@Injectable()
export class SelfReportQueryService {
  constructor(
    private readonly reports: SelfReportDao,
    private readonly scope: ScopeService,
  ) {}

  /**
   * Operators see their IES, students their own reports and the Secretariat
   * every IES. A filter outside the scope gives an empty page, not an error.
   */
  async findAll(
    query: SelfReportQueryDto,
    user: AuthUser,
  ): Promise<Page<SelfReportSummary>> {
    const filters = this.restrictToScope(query, user);
    if (!filters) {
      return toPage([], 0, query);
    }
    const { data, total } = await this.reports.findAll(filters);
    return toPage(data, total, query);
  }

  /**
   * Answers 404 when the report does not exist or is outside the scope; a
   * student must own it in the IES of its account. The answers are withheld
   * from everybody but that student (see `withVisibleAnswers`).
   */
  async findOne(id: string, user: AuthUser): Promise<SelfReportView> {
    const report = await readStoredReport(this.reports.findById(id));
    if (!report) {
      throw new NotFoundException();
    }
    await this.scope.assertStudentAccess(user, {
      id: report.beneficiaryId,
      iesId: report.iesId,
    });
    if (
      user.scope.type === 'STUDENT' &&
      !isOwnReport(studentIdentityOf(user.scope), report)
    ) {
      throw new NotFoundException();
    }
    return withVisibleAnswers(report, user);
  }

  private restrictToScope(
    query: SelfReportQueryDto,
    user: AuthUser,
  ): SelfReportFilters | null {
    const { iesId, studentId } = this.scope.filterFor(user);
    // filterFor gives a student only its id; its IES is part of its identity.
    const scopedIesId =
      user.scope.type === 'STUDENT'
        ? studentIdentityOf(user.scope).iesId
        : iesId;
    if (scopedIesId && query.iesId && query.iesId !== scopedIesId) {
      return null;
    }
    return {
      ...query,
      iesId: scopedIesId ?? query.iesId,
      beneficiaryId: studentId,
    };
  }
}
