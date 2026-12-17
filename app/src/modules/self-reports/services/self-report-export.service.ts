import { ForbiddenException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../../../common/decorators/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { TransactionRunner } from '../../../common/ports/transaction-runner.js';
import { SelfReportDao } from '../dao/self-report.dao.js';
import type { SelfReportExportQueryDto } from '../dto/self-report-query.dto.js';
import { canExportAnswers } from '../rules/answer-visibility.js';
import {
  SELF_REPORT_AUDIT_ENTITY,
  type SelfReportAnswer,
  type SelfReportForm,
  type SelfReportSummary,
} from '../self-reports.types.js';
import { SelfReportFormCatalog } from './self-report-form-catalog.service.js';
import { SelfReportQueryService } from './self-report-query.service.js';

/**
 * What one export holds. `answers` and `forms` are filled only for the
 * DETAILED format: the answers of each report and the versions they answered.
 */
export interface SelfReportExport {
  format: SelfReportExportQueryDto['format'];
  rows: SelfReportSummary[];
  answers: Map<string, SelfReportAnswer[]>;
  forms: Map<string, SelfReportForm>;
}

/**
 * The self-report export (F8.5). Every export is recorded in the audit log,
 * as section 9.3 of the functional design asks ("changes and exports"); the
 * record keeps the filters, the format and the row count, not the rows.
 */
@Injectable()
export class SelfReportExportService {
  constructor(
    private readonly queries: SelfReportQueryService,
    private readonly reports: SelfReportDao,
    private readonly forms: SelfReportFormCatalog,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  /**
   * Same filters and scope as the list, without pages. The DETAILED format
   * adds the answers and is for the administrator only (403 otherwise).
   */
  async export(
    query: SelfReportExportQueryDto,
    user: AuthUser,
  ): Promise<SelfReportExport> {
    if (query.format === 'DETAILED' && !canExportAnswers(user)) {
      throw new ForbiddenException(
        'Only the administrator can export the answers of the self-reports.',
      );
    }
    const rows = await this.queries.findAllForExport(query, user);
    const detail =
      query.format === 'DETAILED'
        ? await this.detailOf(rows)
        : { answers: new Map(), forms: new Map() };
    await this.record(query, user, rows.length);
    return { format: query.format, rows, ...detail };
  }

  /** Answers with one query per IES and each version read once. */
  private async detailOf(rows: SelfReportSummary[]) {
    const [answers, forms] = await Promise.all([
      this.reports.findAnswers(rows),
      this.forms.byIds(rows.map(({ formId }) => formId)),
    ]);
    return { answers, forms };
  }

  private async record(
    query: SelfReportExportQueryDto,
    user: AuthUser,
    rows: number,
  ): Promise<void> {
    await this.transactions.run((tx) =>
      this.audit.record(
        {
          userId: user.id,
          action: 'REPORT_EXPORT',
          entity: SELF_REPORT_AUDIT_ENTITY,
          // An export is not a stored record: each one gets its own id.
          entityId: randomUUID(),
          iesId: user.scope.type === 'IES' ? user.scope.iesId : query.iesId,
          newValue: {
            format: query.format,
            filters: describeFilters(query),
            rows,
          },
        },
        tx,
      ),
    );
  }
}

function describeFilters(query: SelfReportExportQueryDto) {
  return {
    dateFrom: query.dateFrom?.toISOString() ?? null,
    dateTo: query.dateTo?.toISOString() ?? null,
    documentNumber: query.documentNumber ?? null,
    iesId: query.iesId ?? null,
    programId: query.programId ?? null,
  };
}
