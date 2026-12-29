import {
  BadRequestException,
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
  SelfReportFormScoringDto,
} from '../dto/self-report-form.dto.js';
import {
  applyOptionScores,
  selectFormQuestions,
} from '../rules/form-configuration.js';
import {
  assertScoringComplete,
  SelfReportScoringIncompleteError,
} from '../rules/trend-scoring.js';
import {
  SELF_REPORT_FORM_AUDIT_ENTITY,
  type SelfReportForm,
  type SelfReportFormQuestion,
  type SelfReportQuestion,
} from '../self-reports.types.js';
import { SelfReportFormCatalog } from './self-report-form-catalog.service.js';

interface VersionToSave {
  questions: SelfReportFormQuestion[];
  scoring: SelfReportFormScoringDto | undefined;
}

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
   * alter it. With `scoring`, its points are saved in the bank first, so the
   * next versions start from them; without it, the version keeps the trend
   * bands of the one it replaces.
   */
  async createForm(
    dto: CreateSelfReportFormDto,
    user: AuthUser,
  ): Promise<SelfReportForm> {
    const { scoring } = dto;
    const bank = await this.questions.findAll();
    const questions = selectFormQuestions(
      dto.questionIds,
      scoring ? applyOptionScores(bank, scoring.optionScores) : bank,
    );
    if (scoring) assertUsableScoring(questions, scoring);
    try {
      const id = await this.transactions.run((tx) =>
        this.saveVersion({ questions, scoring }, user, tx),
      );
      return await this.findForm(id);
    } catch (error) {
      if (!(error instanceof ConcurrentSelfReportFormError)) throw error;
      throw new ConflictException(
        'Another self-report form version was saved at the same time. Try again.',
      );
    }
  }

  /** The scores of the bank, the version and its audit row commit together. */
  private async saveVersion(
    { questions, scoring }: VersionToSave,
    user: AuthUser,
    tx: Transaction,
  ): Promise<string> {
    if (scoring) await this.questions.saveScores(scoring.optionScores, tx);
    const previous = await this.forms.findCurrent(tx);
    const trendBands = scoring?.trendBands ?? previous?.trendBands ?? null;
    const created = await this.forms.create({ questions, trendBands }, tx);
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
          ...(scoring && { scoring }),
        },
      },
      tx,
    );
    return created.id;
  }
}

/** A scoring sent by the administrator must leave the version ready to answer. */
function assertUsableScoring(
  questions: SelfReportFormQuestion[],
  { trendBands }: SelfReportFormScoringDto,
): void {
  try {
    assertScoringComplete({ id: 'new', questions, trendBands });
  } catch (error) {
    if (!(error instanceof SelfReportScoringIncompleteError)) throw error;
    throw new BadRequestException([`scoring: ${error.reason}`]);
  }
}
