import { Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../common/utils/error-details.js';
import type { AcademicPeriod } from '../academic-periods/academic-periods.types.js';
import { isWindowOpen } from '../self-reports/rules/self-report-window.js';
import { MailService } from '../mail/mail.service.js';
import {
  NoticeDao,
  type ReminderKey,
  type ReminderRecipient,
} from './dao/notice.dao.js';
import { ALERT_LABELS, reminderKind } from './rules/sweep-rules.js';

/** Alerts announced per IES in one sweep. */
const NOTICE_BATCH_SIZE = 25;
/** A reminder that failed is not tried again before this. */
const REMINDER_RETRY_MS = 60 * 60_000;

/** Emails of new alerts and of open self-report windows. */
@Injectable()
export class AlertNoticeService {
  private readonly logger = new Logger(AlertNoticeService.name);

  /** Reminders being sent, or failed lately, and until when to skip them. */
  private readonly held = new Map<string, number>();

  constructor(
    private readonly dao: NoticeDao,
    private readonly mail: MailService,
  ) {}

  /**
   * Announces the pending alerts. An alert is marked before sending, so two
   * sweeps never announce it twice; if nobody receives it, the mark is removed
   * and a later sweep tries again.
   */
  async announceAlerts(iesId: string): Promise<void> {
    const alerts = await this.dao.pendingAlerts(iesId, NOTICE_BATCH_SIZE);
    if (!alerts.length) return;
    const recipients = await this.dao.alertRecipients(iesId);
    for (const alert of alerts) {
      if (!(await this.dao.claimAlert(iesId, alert.id))) continue;
      const notice = {
        studentName: alert.studentName,
        alertLabel: ALERT_LABELS[alert.alertType] ?? 'seguimiento',
      };
      let delivered = 0;
      for (const { email, name } of recipients) {
        const sent = await this.deliver(`alert ${alert.id}`, () =>
          this.mail.sendAlertNoticeEmail(email, name, notice),
        );
        if (sent) delivered += 1;
      }
      if (recipients.length > 0 && delivered === 0) {
        await this.dao.releaseAlert(iesId, alert.id);
      }
    }
  }

  /** Reminds students when a window opens and shortly before it closes. */
  async remindSelfReports(
    iesId: string,
    period: AcademicPeriod,
    now: Date,
  ): Promise<void> {
    for (const window of period.selfReportWindows) {
      const { name: windowName, endDate } = window;
      if (!windowName || !isWindowOpen(window, now)) continue;
      const key = {
        iesId,
        periodId: period.id,
        windowName,
        kind: reminderKind(window, now),
      };
      for (const student of await this.dao.reminderRecipients(key)) {
        await this.remind(key, student, endDate);
      }
    }
  }

  /** Recorded only once sent, so a later sweep retries a failed one. */
  private async remind(
    key: ReminderKey,
    student: ReminderRecipient,
    endDate: Date,
  ): Promise<void> {
    const id = [...Object.values(key), student.beneficiaryId].join('|');
    if ((this.held.get(id) ?? 0) > Date.now()) return;
    this.held.set(id, Number.POSITIVE_INFINITY);
    const sent = await this.deliver(
      `self-report reminder of ${key.windowName}`,
      () =>
        this.mail.sendSelfReportReminderEmail(student.email, student.name, {
          windowName: key.windowName,
          endDate,
        }),
    );
    if (sent) {
      await this.dao.claimReminder(key, student.beneficiaryId);
      this.held.delete(id);
    } else {
      this.held.set(id, Date.now() + REMINDER_RETRY_MS);
    }
  }

  /** A failed email is logged and does not stop the rest. */
  private async deliver(what: string, send: () => Promise<void>) {
    try {
      await send();
      return true;
    } catch (error) {
      this.logger.warn(
        `Could not send the email of ${what}: ${describeError(error)}`,
      );
      return false;
    }
  }
}
