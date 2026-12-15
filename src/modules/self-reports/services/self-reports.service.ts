import { ConflictException, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/decorators/index.js';
import { AuditLogger } from '../../../common/ports/audit-logger.js';
import { EventPublisher } from '../../../common/ports/event-publisher.js';
import { TenantTransactionRunner } from '../../../common/ports/tenant-transaction-runner.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import {
  DuplicateSelfReportError,
  SelfReportDao,
  UnreadableSelfReportError,
  type SelfReportWindowKey,
} from '../dao/self-report.dao.js';
import type { SubmitSelfReportDto } from '../dto/submit-self-report.dto.js';
import { assertAnsweredCurrentForm } from '../rules/form-selection.js';
import { assertValidAnswers } from '../rules/self-report-answers.js';
import { isEligibleToSubmit } from '../rules/self-report-eligibility.js';
import {
  SELF_REPORT_AUDIT_ENTITY,
  SELF_REPORT_SUBMITTED_EVENT,
  type NewSelfReport,
  type OpenSelfReportWindow,
  type SelfReport,
  type SelfReportAvailability,
  type SelfReportForm,
  type SelfReportSubmittedEvent,
} from '../self-reports.types.js';
import { SelfReportTrendCalculator } from '../trend-calculator.js';
import type { StudentIdentity } from '../rules/student-identity.js';
import { SelfReportContextService } from './self-report-context.service.js';
import { readStoredReport } from './stored-report.js';

/** The student's side of the self-reports: availability, form and submission. */
@Injectable()
export class SelfReportsService {
  constructor(
    private readonly context: SelfReportContextService,
    private readonly reports: SelfReportDao,
    private readonly trends: SelfReportTrendCalculator,
    private readonly transactions: TenantTransactionRunner,
    private readonly audit: AuditLogger,
    private readonly events: EventPublisher,
  ) {}

  /**
   * Whether the student may answer now, or the report already sent (F8.1,
   * F8.2). A stored report is shown before the status is checked, so a
   * beneficiary whose status changed after submitting still sees the result.
   */
  async availability(
    user: AuthUser,
    now = new Date(),
  ): Promise<SelfReportAvailability> {
    const student = this.context.studentOf(user);
    const window = await this.context.openWindow(now);
    if (!window) {
      return { status: 'NO_OPEN_WINDOW', window: null, submission: null };
    }

    const beneficiary = await this.context.beneficiaryOf(user, student);
    const submission = await readStoredReport(
      this.reports.findByWindow(keyOf(student, window)),
    );
    if (submission) {
      return { status: 'ALREADY_SUBMITTED', window, submission };
    }
    if (!isEligibleToSubmit(beneficiary.status)) {
      return { status: 'NOT_ELIGIBLE', window, submission: null };
    }
    return { status: 'AVAILABLE', window, submission: null };
  }

  /**
   * The form version to answer in the open window. Same checks as the
   * submission: an ineligible or already answered student gets 409.
   */
  async currentForm(
    user: AuthUser,
    now = new Date(),
  ): Promise<{ form: SelfReportForm; window: OpenSelfReportWindow }> {
    const student = this.context.studentOf(user);
    const window = await this.context.requireOpenWindow(now);
    await this.assertMayAnswer(user, keyOf(student, window));
    return { form: await this.context.applicableForm(), window };
  }

  /**
   * Stores the answers of the open window once per student. Identity, IES,
   * window, date and trend come from the server, never from the body.
   */
  async submit(
    user: AuthUser,
    dto: SubmitSelfReportDto,
    now = new Date(),
  ): Promise<SelfReport> {
    const student = this.context.studentOf(user);
    const window = await this.context.requireOpenWindow(now);
    const form = await this.context.applicableForm();
    assertAnsweredCurrentForm(form, dto.formId);
    assertValidAnswers(form.questions, dto.answers);
    const key = keyOf(student, window);
    await this.assertMayAnswer(user, key);

    const trend = this.trends.calculate(form, dto.answers);
    const data = {
      ...key,
      formId: form.id,
      answers: dto.answers,
      trend,
      submittedAt: now,
    };

    // The report and its audit row commit together in the schema of the IES.
    const report = await this.transactions.run(key.iesId, (tx) =>
      this.store(data, user, tx),
    );
    // Published after the commit, never inside the transaction. The bus is
    // InProcessEventPublisher: in memory, no retries, no outbox. It logs and
    // swallows a failing handler, so a stored report is never answered as an
    // error; an event lost on a failure or a restart is not recovered.
    await this.events.publish(
      SELF_REPORT_SUBMITTED_EVENT,
      toEvent(report, data),
    );
    return report;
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
    if (await this.hasReport(key)) {
      throw alreadySubmitted();
    }
  }

  /** A stored report counts even when its answers cannot be read. */
  private async hasReport(key: SelfReportWindowKey): Promise<boolean> {
    try {
      return (await this.reports.findByWindow(key)) !== null;
    } catch (error) {
      if (error instanceof UnreadableSelfReportError) return true;
      throw error;
    }
  }

  /**
   * Inserts and audits in one transaction. The audit keeps no answers and no
   * trend: they are well-being data and no audit rule asks for them.
   */
  private async store(
    data: NewSelfReport,
    user: AuthUser,
    tx: Transaction,
  ): Promise<SelfReport> {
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
        },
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
  };
}

function alreadySubmitted(): ConflictException {
  return new ConflictException(
    'The self-report of this window was already submitted.',
  );
}

function toEvent(
  report: SelfReport,
  data: NewSelfReport,
): SelfReportSubmittedEvent {
  return {
    selfReportId: report.id,
    beneficiaryId: report.beneficiaryId,
    iesId: report.iesId,
    periodId: report.periodId,
    windowName: report.windowName,
    trend: data.trend,
    submittedAt: report.submittedAt,
  };
}
