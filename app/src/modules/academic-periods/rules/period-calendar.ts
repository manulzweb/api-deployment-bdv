import { BadRequestException } from '@nestjs/common';
import type { DateWindow, PeriodCalendar } from '../academic-periods.types.js';

/**
 * Checks that the dates are coherent:
 * - startDate < gradeDeadline <= endDate
 * - every window starts before it ends and fits within the period
 */
export function assertCoherentCalendar(calendar: PeriodCalendar): void {
  const { startDate, endDate, gradeDeadline } = calendar;

  if (startDate >= endDate) {
    throw new BadRequestException('startDate must be before endDate.');
  }
  if (gradeDeadline <= startDate || gradeDeadline > endDate) {
    throw new BadRequestException(
      'gradeDeadline must be after startDate and not after endDate.',
    );
  }
  assertWindowsFit('gradeCutoffWindows', calendar);
  assertWindowsFit('selfReportWindows', calendar);
}

function assertWindowsFit(
  field: 'gradeCutoffWindows' | 'selfReportWindows',
  calendar: PeriodCalendar,
): void {
  calendar[field].forEach((window, index) => {
    if (!isWithinPeriod(window, calendar)) {
      throw new BadRequestException(
        `${field}[${index}] must start before it ends and fit within the period.`,
      );
    }
  });
}

function isWithinPeriod(window: DateWindow, period: PeriodCalendar): boolean {
  return (
    window.startDate < window.endDate &&
    window.startDate >= period.startDate &&
    window.endDate <= period.endDate
  );
}
