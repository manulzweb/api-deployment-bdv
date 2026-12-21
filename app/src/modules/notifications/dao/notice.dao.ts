import type { ReminderKind } from '../rules/sweep-rules.js';

export interface Recipient {
  email: string;
  name: string;
}

/** An open alert whose email has not been sent. */
export interface PendingNotice {
  id: string;
  alertType: string;
  studentName: string;
}

export interface ReminderKey {
  iesId: string;
  periodId: string;
  windowName: string;
  kind: ReminderKind;
}

export type ReminderRecipient = Recipient & { beneficiaryId: string };

/** Data of the emails the sweep sends. */
export abstract class NoticeDao {
  abstract pendingAlerts(
    iesId: string,
    limit: number,
  ): Promise<PendingNotice[]>;
  /** Marks the alert as notified; false when someone else already did. */
  abstract claimAlert(iesId: string, alertId: string): Promise<boolean>;
  /** Active operators of the IES and active administrators. */
  abstract alertRecipients(iesId: string): Promise<Recipient[]>;
  /**
   * Students with an account who may submit, have not submitted the window and
   * have not received this reminder.
   */
  abstract reminderRecipients(key: ReminderKey): Promise<ReminderRecipient[]>;
  /** Records the reminder; false when it was already recorded. */
  abstract claimReminder(
    key: ReminderKey,
    beneficiaryId: string,
  ): Promise<boolean>;
}
