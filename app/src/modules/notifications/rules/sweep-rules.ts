import { AlertType } from '../../../common/enums/index.js';
import { isReportMonth } from '../../academic-periods/rules/period-calendar.js';
import type { DateWindow } from '../../academic-periods/academic-periods.types.js';

/** Days before a self-report window closes when the last reminder goes out. */
const SELF_REPORT_REMINDER_DAYS = 3;

/** Closing reason of an alert the sweep closes because its cause is gone. */
export const RESOLVED_REASON = 'Resolved by the student record.';

export enum ReminderKind {
  OPENING = 'OPENING',
  CLOSING = 'CLOSING',
}

/** Alert types as people read them in an email. */
export const ALERT_LABELS: Readonly<Record<string, string>> = {
  [AlertType.RISK_ESCALATION]: 'aumento del riesgo',
  [AlertType.CUTOFF_MISSING]: 'notas de corte pendientes',
  [AlertType.SELF_REPORT_MISSING]: 'autorreporte pendiente',
};

/** A window a student can be asked about: it needs a name and a report month. */
export type ReportWindow = DateWindow & { name: string };

function isReportWindow(window: DateWindow): window is ReportWindow {
  return Boolean(window.name) && isReportMonth(window);
}

/** Windows that already ended; the end instant itself is still open. */
export function closedWindows(
  windows: readonly DateWindow[],
  now: Date,
): ReportWindow[] {
  return windows.filter(isReportWindow).filter((w) => w.endDate < now);
}

/** The reminder due for an open window at `now`. */
export function reminderKind(window: DateWindow, now: Date): ReminderKind {
  const lastDays = SELF_REPORT_REMINDER_DAYS * 24 * 60 * 60 * 1000;
  return window.endDate.getTime() - now.getTime() <= lastDays
    ? ReminderKind.CLOSING
    : ReminderKind.OPENING;
}
