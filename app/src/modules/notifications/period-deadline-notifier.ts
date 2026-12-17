import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { EventSubscriber } from '../../common/ports/event-subscriber.js';
import { describeError } from '../../common/utils/error-details.js';
import { AcademicPeriodsService } from '../academic-periods/services/academic-periods.service.js';
import {
  ACADEMIC_PERIOD_OPENED_EVENT,
  type AcademicPeriodOpenedEvent,
} from '../academic-periods/academic-periods.types.js';
import { MailService } from '../mail/mail.service.js';
import { DeadlineRecipientDao } from './dao/deadline-recipient.dao.js';

const EMAIL_BATCH_SIZE = 10;

/** Sends period deadline notices when a period opens. */
@Injectable()
export class PeriodDeadlineNotifier implements OnModuleInit {
  private readonly logger = new Logger(PeriodDeadlineNotifier.name);

  constructor(
    private readonly events: EventSubscriber,
    private readonly periods: AcademicPeriodsService,
    private readonly recipients: DeadlineRecipientDao,
    private readonly mail: MailService,
  ) {}

  onModuleInit(): void {
    this.events.subscribe(ACADEMIC_PERIOD_OPENED_EVENT, (payload) => {
      // Not awaited: a slow mail server must not delay opening the period.
      void this.notifyInBackground(payload as AcademicPeriodOpenedEvent);
      return Promise.resolve();
    });
  }

  private async notifyInBackground(
    event: AcademicPeriodOpenedEvent,
  ): Promise<void> {
    try {
      await this.notify(event);
    } catch (error) {
      // Nobody awaits this work, so the log is the only trace of the failure.
      this.logger.error(
        `Period deadline notices failed: ${describeError(error)}`,
      );
    }
  }

  async notify(event: AcademicPeriodOpenedEvent): Promise<void> {
    const period = await this.periods.findOne(event.periodId);
    const recipients = await this.recipients.findActiveOperators();
    if (recipients.length === 0) return;

    const calendars = period.gradeCutoffWindows.some((w) => w.modelId)
      ? await this.periods.calendars(
          period,
          recipients.map((r) => r.iesId),
        )
      : null;
    let failures = 0;
    let firstFailure: unknown;
    for (const batch of splitIntoBatches(recipients, EMAIL_BATCH_SIZE)) {
      const results = await Promise.allSettled(
        batch.map((recipient) =>
          this.mail.sendPeriodDeadlinesEmail(recipient.email, recipient.name, {
            periodCode: period.code,
            windows: calendars
              ? (calendars.get(recipient.iesId) ?? [])
              : period.gradeCutoffWindows.filter((window) => !window.modelId),
            gradeDeadline: period.gradeDeadline,
          }),
        ),
      );
      for (const result of results) {
        if (result.status === 'rejected') {
          failures += 1;
          firstFailure ??= result.reason;
        }
      }
    }

    if (failures > 0) {
      this.logger.error(
        `Failed to send ${failures} of ${recipients.length} period deadline emails: ${describeError(firstFailure)}`,
      );
    }
  }
}

function splitIntoBatches<T>(items: readonly T[], batchSize: number): T[][] {
  const batches: T[][] = [];
  for (let index = 0; index < items.length; index += batchSize) {
    batches.push(items.slice(index, index + batchSize));
  }
  return batches;
}
