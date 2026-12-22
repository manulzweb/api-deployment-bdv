import { ConflictException } from '@nestjs/common';
import { isReportMonth } from '../../academic-periods/rules/period-calendar.js';
import type {
  AcademicPeriod,
  DateWindow,
} from '../../academic-periods/academic-periods.types.js';
import type { OpenSelfReportWindow } from '../self-reports.types.js';

/** Length of `self_reports.window_name`, which stores the window name. */
const MAX_WINDOW_NAME_LENGTH = 50;

/**
 * A window is open from its start to its end, both included. A date-only
 * `endDate` was already stored as the end of that day in Colombia
 * (`endOfDayInputSchema`), so the last day is open until 23:59:59.999 -05:00.
 */
export function isWindowOpen(window: DateWindow, now: Date): boolean {
  return (
    window.startDate <= now && now <= window.endDate && isReportMonth(window)
  );
}

/**
 * The self-report window open at `now` among the given periods, or null.
 *
 * Throws 409 when the calendar does not identify a single window: two open
 * windows at once (no overlap policy exists yet) or an open window without a
 * name that fits `self_reports.window_name`.
 */
export function findOpenWindow(
  periods: AcademicPeriod[],
  now: Date,
): OpenSelfReportWindow | null {
  const open = periods.flatMap((period) =>
    period.selfReportWindows
      .filter((window) => isWindowOpen(window, now))
      .map((window) => ({ periodId: period.id, window })),
  );

  const [first, ...others] = open;
  if (!first) return null;
  if (others.length > 0) {
    throw new ConflictException(
      'More than one self-report window is open; the calendar must be corrected.',
    );
  }

  const { periodId, window } = first;
  if (!window.name || window.name.length > MAX_WINDOW_NAME_LENGTH) {
    throw new ConflictException(
      `The open self-report window needs a name of up to ${MAX_WINDOW_NAME_LENGTH} characters.`,
    );
  }
  return {
    periodId,
    windowName: window.name,
    startDate: window.startDate,
    endDate: window.endDate,
  };
}
