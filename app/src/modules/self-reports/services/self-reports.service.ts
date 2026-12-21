import { ConflictException, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import { StudentRiskRefresher } from '../../../common/ports/student-risk-refresher.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  DuplicateSelfReportError,
  SelfReportDao,
  type SelfReportWindowKey,
} from '../dao/self-report.dao.js';
import type { SubmitSelfReportDto } from '../dto/submit-self-report.dto.js';
import { assertAnsweredCurrentForm } from '../rules/form-selection.js';
import { assertValidAnswers } from '../rules/self-report-answers.js';
import { isEligibleToSubmit } from '../rules/self-report-eligibility.js';
import {
  SelfReportScoringIncompleteError,
  calculateTrend,
} from '../rules/trend-scoring.js';
import {
  SELF_REPORT_AUDIT_ENTITY,
  SELF_REPORT_SUBMITTED_EVENT,
  type NewSelfReport,
  type OpenSelfReportWindow,
  type SelfReport,
  type SelfReportAnswer,
  type SelfReportAvailability,
  type SelfReportForm,
  type SelfReportSubmittedEvent,
  type SelfReportTrend,
} from '../self-reports.types.js';
import type { StudentIdentity } from '../rules/student-identity.js';
import { SelfReportContextService } from './self-report-context.service.js';

/** A report just stored, with the answers it was stored with. */
export type SubmittedSelfReport = SelfReport & { answers: SelfReportAnswer[] };

/** The student's side of the self-reports: availability, form and submission. */
@Injectable()
export class SelfReportsService {
  constructor(
    private readonly context: SelfReportContextService,
    private readonly reports: SelfReportDao,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
    private readonly events: EventPublisher,
    private readonly risk: StudentRiskRefresher,
  ) {}

  /**
   * Whether the student may answer now, with the form to answer (F8.1,
   * F8.2). A stored report is shown before the status is checked, so a
   * beneficiary whose status changed after submitting still sees the result.
   */
  async availability(
    user: AuthUser,
    now = new Date(),
  ): Promise<SelfReportAvailability> {
    const student = this.context.studentOf(user);
    const window = await this.context.openWindow(now);
    if (!window) return unavailable('NO_OPEN_WINDOW', null);

    const beneficiary = await this.context.beneficiaryOf(user, student);
    const submission = await this.reports.findByWindow(keyOf(student, window));
    if (submission) {
      return { status: 'ALREADY_SUBMITTED', window, form: null, submission };
    }
    if (!isEligibleToSubmit(beneficiary.status)) {
      return unavailable('NOT_ELIGIBLE', window);
    }
    const form = await this.context.answerableForm();
    if (!form) return unavailable('FORM_NOT_READY', window);
    return { status: 'AVAILABLE', window, form, submission: null };
  }

  /**
   * Stores the answers of the open window once per student, one row per
   * answer. Identity, IES, window, date and trend come from the server,
   * never from the body; the trend from the scoring of the version.
   */
  async submit(
    user: AuthUser,
    dto: SubmitSelfReportDto,
    now = new Date(),
  ): Promise<SubmittedSelfReport> {
    const student = this.context.studentOf(user);
    const window = await this.context.requireOpenWindow(now);
    const form = await this.context.requireAnswerableForm();
    assertAnsweredCurrentForm(form, dto.formId);
    const answers = assertValidAnswers(form, dto.answers);
    const key = keyOf(student, window);
    await this.assertMayAnswer(user, key);

    const data: NewSelfReport = {
      iesId: key.iesId,
      beneficiaryId: key.beneficiaryId,
      periodId: key.periodId,
      windowName: key.windowName,
      formId: form.id,
      answers,
      trend: trendOf(form, answers),
      submittedAt: now,
    };

    // The report, its answers, its audit row and the refreshed risk commit
    // together in the schema of the IES.
    const report = await this.transactions.run(key.iesId, (tx) =>
      this.store(data, user, tx, key),
    );
    // Published after the commit, never inside the transaction, and without
    // the answers. The bus is InProcessEventPublisher: in memory, no
    // retries, no outbox. It logs and swallows a failing handler, so a
    // stored report is never answered as an error; an event lost on a
    // failure or a restart is not recovered.
    await this.events.publish(SELF_REPORT_SUBMITTED_EVENT, toEvent(report));
    return { ...report, answers };
  }

  /** 404 without a student record; 409 when ineligible or already submitted. */
  private async assertMayAnswer(
    user: AuthUser,
    key: SelfReportWindowKey,
  ): Promise<void> {
    const beneficiary = await this.context.beneficiaryOf(user, key);
    if (!isEligibleToSubmit(beneficiary.status)) {
      throw new ConflictException(
        'The beneficiary status does not allow submitting self-reports.',
      );
    }
  }

  /**
   * Inserts and audits in one transaction. The audit keeps no answers and no
   * trend: they are well-being data and no audit rule asks for them; it
   * keeps how many answers were stored.
   */
  private async store(
    data: NewSelfReport,
    user: AuthUser,
    tx: Transaction,
    key: SelfReportWindowKey,
  ): Promise<SelfReport> {
    if (await this.reports.findByWindow(key, tx)) throw alreadySubmitted();
    const report = await this.createOnce(data, tx);
    await this.audit.record(
      {
        userId: user.id,
        action: 'CREATE',
        entity: SELF_REPORT_AUDIT_ENTITY,
        entityId: report.id,
        iesId: report.iesId,
        studentId: report.beneficiaryId,
        newValue: {
          periodId: report.periodId,
          windowName: report.windowName,
          formId: report.formId,
          answerCount: data.answers.length,
        },
      },
      tx,
    );
    await this.risk.refresh(
      {
        iesId: report.iesId,
        beneficiaryId: report.beneficiaryId,
        periodId: report.periodId,
      },
      tx,
    );
    return report;
  }

  /** Only the unique key of `self_reports` becomes 409; other errors pass. */
  private async createOnce(
    data: NewSelfReport,
    tx: Transaction,
  ): Promise<SelfReport> {
    try {
      return await this.reports.create(data, tx);
    } catch (error) {
      if (error instanceof DuplicateSelfReportError) {
        throw alreadySubmitted();
      }
      throw error;
    }
  }
}

function keyOf(
  student: StudentIdentity,
  window: OpenSelfReportWindow,
): SelfReportWindowKey {
  return {
    iesId: student.iesId,
    beneficiaryId: student.beneficiaryId,
    periodId: window.periodId,
    windowName: window.windowName,
    interval: { gte: window.startDate, lte: window.endDate },
  };
}

function alreadySubmitted(): ConflictException {
  return new ConflictException(
    'The self-report of this window was already submitted.',
  );
}

function unavailable(
  status: 'NO_OPEN_WINDOW' | 'NOT_ELIGIBLE' | 'FORM_NOT_READY',
  window: OpenSelfReportWindow | null,
): SelfReportAvailability {
  return { status, window, form: null, submission: null };
}

/**
 * The form was checked as answerable just before; an incomplete scoring
 * here means it changed in between, which is a conflict, not a default.
 */
function trendOf(
  form: SelfReportForm,
  answers: SelfReportAnswer[],
): SelfReportTrend | null {
  try {
    return calculateTrend(form, answers);
  } catch (error) {
    if (!(error instanceof SelfReportScoringIncompleteError)) throw error;
    throw new ConflictException(
      'The self-report form is not ready: it needs an approved scoring.',
    );
  }
}

function toEvent(report: SelfReport): SelfReportSubmittedEvent {
  return {
    selfReportId: report.id,
    beneficiaryId: report.beneficiaryId,
    iesId: report.iesId,
    periodId: report.periodId,
    windowName: report.windowName,
    trend: report.trend,
    submittedAt: report.submittedAt,
  };
}
