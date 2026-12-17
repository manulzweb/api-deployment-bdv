import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import { toPage } from '../../../common/utils/to-page.js';
import { ScopeService } from '../../auth/index.js';
import {
  SelfReportDao,
  type SelfReportFilters,
} from '../dao/self-report.dao.js';
import type {
  SelfReportExportQueryDto,
  SelfReportQueryDto,
} from '../dto/self-report-query.dto.js';
import { canSeeAnswers, canSeeScores } from '../rules/answer-visibility.js';
import { isOwnReport, studentIdentityOf } from '../rules/student-identity.js';
import type {
  SelfReportDetail,
  SelfReportForm,
  SelfReportSummary,
  SelfReportView,
} from '../self-reports.types.js';
import { SelfReportFormCatalog } from './self-report-form-catalog.service.js';

/**
 * Most rows one export may hold (PROVISIONAL technical limit): it bounds the
 * memory of building the workbook. A larger result asks for narrower filters.
 */
export const SELF_REPORT_EXPORT_MAX_ROWS = 10_000;

/** Queries of section F8.5, always inside the user's scope. */
@Injectable()
export class SelfReportQueryService {
  private readonly logger = new Logger(SelfReportQueryService.name);

  constructor(
    private readonly reports: SelfReportDao,
    private readonly forms: SelfReportFormCatalog,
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
   * Every row that matches the filters inside the scope, for the export:
   * the same filters and scope as the list, without pages. Answers 400 when
   * they are more than {@link SELF_REPORT_EXPORT_MAX_ROWS}.
   */
  async findAllForExport(
    query: SelfReportExportQueryDto,
    user: AuthUser,
  ): Promise<SelfReportSummary[]> {
    const page = { page: 1, limit: SELF_REPORT_EXPORT_MAX_ROWS };
    const filters = this.restrictToScope({ ...query, ...page }, user);
    if (!filters) return [];

    const { data, total } = await this.reports.findAll(filters);
    if (total > SELF_REPORT_EXPORT_MAX_ROWS) {
      throw new BadRequestException(
        `The export would hold ${total} self-reports; narrow the filters to ${SELF_REPORT_EXPORT_MAX_ROWS} or fewer.`,
      );
    }
    return data;
  }

  /**
   * Answers 404 when the report does not exist or is outside the scope; a
   * student must own it in the IES of its account. Only the users of
   * `canSeeAnswers` receive the answers and the questions of the form
   * version they answered; for everybody else both are null. Only the users
   * of `canSeeScores` receive that form with its scores.
   */
  async findOne(id: string, user: AuthUser): Promise<SelfReportView> {
    const report = await this.reports.findById(id);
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
    if (!canSeeAnswers(report, user)) {
      return { ...report, answers: null, form: null, showScores: false };
    }
    return {
      ...report,
      form: await this.answeredForm(report),
      showScores: canSeeScores(user),
    };
  }

  /** The version the report answered, which may no longer be active. */
  private async answeredForm(
    report: SelfReportDetail,
  ): Promise<SelfReportForm> {
    const form = await this.forms.byId(report.formId);
    if (!form) {
      // The foreign key of self_reports.form_id keeps the version; reaching
      // this means the data was changed outside the API.
      this.logger.error(
        `Self-report "${report.id}" answered a form version that is gone.`,
      );
      throw new InternalServerErrorException(
        'The stored self-report could not be read.',
      );
    }
    return form;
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
