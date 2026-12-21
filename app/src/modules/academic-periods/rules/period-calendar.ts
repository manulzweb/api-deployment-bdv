import { BadRequestException } from '@nestjs/common';
import type { DateWindow, PeriodCalendar } from '../academic-periods.types.js';

const REPORT_MONTHS = new Set(['03', '06', '09', '12']);
const programMonth = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
});

/** An entire reporting window belongs to one quarter-end month in Colombia. */
export function isReportMonth(window: DateWindow): boolean {
  const month = programMonth.format(window.startDate);
  return (
    REPORT_MONTHS.has(month.slice(0, 2)) &&
    month === programMonth.format(window.endDate)
  );
}

function assertReportWindows(windows: DateWindow[]) {
  const names = new Set<string>();
  const sorted = [...windows].sort(
    (a, b) => a.startDate.getTime() - b.startDate.getTime(),
  );
  for (const [index, window] of sorted.entries()) {
    if (!isReportMonth(window))
      throw new BadRequestException(
        'A self-report window must stay within March, June, September or December in Colombia.',
      );
    if (
      !window.name?.trim() ||
      window.name.length > 50 ||
      names.has(window.name)
    )
      throw new BadRequestException(
        'Each self-report window requires a unique name of up to 50 characters.',
      );
    if (index > 0 && sorted[index - 1].endDate >= window.startDate)
      throw new BadRequestException('Self-report windows must not overlap.');
    names.add(window.name);
  }
}

/**
 * Checks that the dates are coherent:
 * - startDate < endDate < gradeDeadline
 * - every window starts before it ends and fits within the period
 */
export function assertCoherentCalendar(calendar: PeriodCalendar): void {
  const { startDate, endDate, gradeDeadline } = calendar;

  if (startDate >= endDate) {
    throw new BadRequestException('startDate must be before endDate.');
  }
  if (gradeDeadline <= endDate) {
    throw new BadRequestException('gradeDeadline must be after endDate.');
  }
  if (calendar.selfReportWindows.some((w) => w.iesId || w.modelId)) {
    throw new BadRequestException(
      'Only grade cutoffs support institution or model overrides.',
    );
  }
  assertUniqueCutoffs(calendar.gradeCutoffWindows);
  assertWindowsFit('gradeCutoffWindows', calendar);
  assertWindowsFit('selfReportWindows', calendar);
  assertReportWindows(calendar.selfReportWindows);
}

function assertUniqueCutoffs(windows: DateWindow[]): void {
  const keys = new Set<string>();
  for (const [index, window] of windows.entries()) {
    if (
      (window.iesId && !window.modelId) ||
      (window.modelId && !window.cutoffOrder)
    ) {
      throw new BadRequestException(
        'A cutoff override requires a model and a cutoff order.',
      );
    }
    const key = JSON.stringify([
      window.modelId,
      window.iesId,
      window.cutoffOrder ?? index + 1,
    ]);
    if (keys.has(key))
      throw new BadRequestException('Duplicate cutoff in the same calendar.');
    keys.add(key);
  }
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

/** Resolve each cutoff by IES override, model default, then legacy semester default. */
export function resolveCutoffs(
  windows: DateWindow[],
  iesId: string,
  models: Array<{ modelId: string; cutoffs: number }>,
): DateWindow[] {
  const selected = new Set<DateWindow>();
  const common = new Map<number, DateWindow>();
  windows.forEach((w, index) => {
    if (!w.modelId && !w.iesId) common.set(w.cutoffOrder ?? index + 1, w);
  });
  if (!models.length) return [...common.values()];
  for (const model of models) {
    const byOrder = new Map(common);
    for (const scope of [undefined, iesId]) {
      for (const w of windows) {
        if (w.modelId === model.modelId && w.iesId === scope && w.cutoffOrder)
          byOrder.set(w.cutoffOrder, w);
      }
    }
    for (const [order, w] of byOrder)
      if (order <= model.cutoffs) selected.add(w);
  }
  return [...selected].sort(
    (a, b) => a.endDate.getTime() - b.endDate.getTime(),
  );
}
