import type { z } from 'zod';
import type { StoredRecord } from '../../common/persistence/in-memory-store.js';
import type { periodStatusSchema } from './schemas/period-response.schema.js';

export type PeriodStatus = z.infer<typeof periodStatusSchema>;

export interface DateWindow {
  name?: string;
  cutoffOrder?: number;
  startDate: Date;
  endDate: Date;
}

/** Dates that define the calendar of a period. */
export interface PeriodCalendar {
  startDate: Date;
  endDate: Date;
  /** Ordinary deadline to submit grades. */
  gradeDeadline: Date;
  gradeCutoffWindows: DateWindow[];
  selfReportWindows: DateWindow[];
}

export interface AcademicPeriod extends StoredRecord, PeriodCalendar {
  code: string;
  status: PeriodStatus;
}

/** Exceptions of a period for one IES (`period_ies_configs`). */
export interface PeriodIesConfig extends StoredRecord {
  periodId: string;
  iesId: string;
  extendedDeadline: Date | null;
  extensionReason: string | null;
  closed: boolean;
  closedAt: Date | null;
  closingReason: string | null;
}

export const PERIOD_AUDIT_ENTITY = 'academic_periods';

export const ACADEMIC_PERIOD_OPENED_EVENT = 'academic-period.opened';

export interface AcademicPeriodOpenedEvent {
  periodId: string;
  code: string;
  userId: string;
  openedAt: Date;
}
