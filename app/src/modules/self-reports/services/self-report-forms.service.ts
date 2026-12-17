import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import type { Page } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import {
  TransactionRunner,
  type Transaction,
} from '../../../common/ports/transaction-runner.js';
import { toPage } from '../../../common/utils/to-page.js';
import { SelfReportQuestionDao } from '../dao/self-report-question.dao.js';
import {
  ConcurrentSelfReportFormError,
  SelfReportFormDao,
} from '../dao/self-report-form.dao.js';
import type {
  CreateSelfReportFormDto,
  SelfReportFormQueryDto,
} from '../dto/self-report-form.dto.js';
import { selectFormQuestions } from '../rules/form-configuration.js';
import {
  SELF_REPORT_FORM_AUDIT_ENTITY,
  type SelfReportForm,
  type SelfReportFormQuestion,
  type SelfReportQuestion,
} from '../self-reports.types.js';
import { SelfReportFormCatalog } from './self-report-form-catalog.service.js';

/**
 * The questionnaire as the administrator configures it: the bank of preset
 * questions, and the versions that enable a subset of them. A change never
 * edits a version: it saves a new one, so every report keeps the version it
 * answered.
 */
@Injectable()
export class SelfReportFormsService {
  constructor(
    private readonly questions: SelfReportQuestionDao,
    private readonly forms: SelfReportFormDao,
    private readonly catalog: SelfReportFormCatalog,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditLogger,
  ) {}

  async findQuestions(
    query: PaginationQueryDto,
  ): Promise<Page<SelfReportQuestion>> {
    const { data, total } = await this.questions.findPage(query);
    return toPage(data, total, query);
  }

  async findQuestion(id: string): Promise<SelfReportQuestion> {
    const question = await this.questions.findById(id);
    if (!question) throw new NotFoundException();
    return question;
  }

  /** Versions, newest first; `active=true` gives the current one. */
  async findForms(
    query: SelfReportFormQueryDto,
  ): Promise<Page<SelfReportForm>> {
    const { data, total } = await this.catalog.page(query);
    return toPage(data, total, query);
  }

  async findForm(id: string): Promise<SelfReportForm> {
    const form = await this.catalog.byId(id);
    if (!form) throw new NotFoundException();
    return form;
  }

  /**
   * Saves the questions enabled as the next version, the only active one.
   * The version keeps a copy of those questions as the bank has them now
   * (options and scores included), so a later change to the bank does not
   * alter it, and the trend bands of the version it replaces: the scoring
   * is not configured here, it is approved separately.
   */
  async createForm(
    dto: CreateSelfReportFormDto,
    user: AuthUser,
  ): Promise<SelfReportForm> {
    const questions = selectFormQuestions(
      dto.questionIds,
      await this.questions.findAll(),
    );
    try {
      const id = await this.transactions.run((tx) =>
        this.saveVersion(questions, user, tx),
      );
      return await this.findForm(id);
    } catch (error) {
      if (!(error instanceof ConcurrentSelfReportFormError)) throw error;
      throw new ConflictException(
        'Another self-report form version was saved at the same time. Try again.',
      );
    }
  }

  /** The version and its audit row commit together. */
  private async saveVersion(
    questions: SelfReportFormQuestion[],
    user: AuthUser,
    tx: Transaction,
  ): Promise<string> {
    const previous = await this.forms.findCurrent(tx);
    const created = await this.forms.create(
      { questions, trendBands: previous?.trendBands ?? null },
      tx,
    );
    await this.audit.record(
      {
        userId: user.id,
        action: 'CREATE',
        entity: SELF_REPORT_FORM_AUDIT_ENTITY,
        entityId: created.id,
        oldValue: previous
          ? { formId: previous.id, version: previous.version }
          : null,
        newValue: {
          version: created.version,
          questionIds: questions.map(({ id }) => id),
        },
      },
      tx,
    );
    return created.id;
  }
}
