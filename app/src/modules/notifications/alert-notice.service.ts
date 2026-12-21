import { Injectable, Logger } from '@nestjs/common';
import { describeError } from '../../common/utils/error-details.js';
import type { AcademicPeriod } from '../academic-periods/academic-periods.types.js';
import { isWindowOpen } from '../self-reports/rules/self-report-window.js';
import { MailService } from '../mail/mail.service.js';
import { NoticeDao } from './dao/notice.dao.js';
import { ALERT_LABELS, reminderKind } from './rules/sweep-rules.js';

/** Alerts announced per IES in one sweep. */
const NOTICE_BATCH_SIZE = 25;

/** Emails of new alerts and of open self-report windows. */
@Injectable()
export class AlertNoticeService {
  private readonly logger = new Logger(AlertNoticeService.name);

  constructor(
    private readonly dao: NoticeDao,
    private readonly mail: MailService,
  ) {}

  /**
   * Announces the pending alerts. An alert is marked before sending, so it is
   * announced once even without a working mail server.
   */
  async announceAlerts(iesId: string): Promise<void> {
    const alerts = await this.dao.pendingAlerts(iesId, NOTICE_BATCH_SIZE);
    if (!alerts.length) return;
    const recipients = await this.dao.alertRecipients(iesId);
    for (const alert of alerts) {
      if (!(await this.dao.claimAlert(iesId, alert.id))) continue;
      const notice = {
        studentName: alert.studentName,
        alertLabel: ALERT_LABELS[alert.alertType] ?? 'follow-up',
      };
      for (const { email, name } of recipients) {
        await this.deliver(`alert ${alert.id}`, () =>
          this.mail.sendAlertNoticeEmail(email, name, notice),
        );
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
        if (!(await this.dao.claimReminder(key, student.beneficiaryId)))
          continue;
        await this.deliver(`self-report reminder of ${windowName}`, () =>
          this.mail.sendSelfReportReminderEmail(student.email, student.name, {
            windowName,
            endDate,
          }),
        );
      }
    }
  }

  /** A failed email is logged, never retried, and does not stop the rest. */
  private async deliver(what: string, send: () => Promise<void>) {
    try {
      await send();
    } catch (error) {
      this.logger.warn(
        `Could not send the email of ${what}: ${describeError(error)}`,
      );
    }
  }
}
