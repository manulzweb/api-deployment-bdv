import type { BaseEntity } from '../../common/entities/base.entity.js';
import type { PeriodStatus } from '../../common/enums/index.js';

export interface DateWindow {
  name?: string;
  modelId?: string;
  iesId?: string;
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

export interface AcademicPeriod extends BaseEntity, PeriodCalendar {
  code: string;
  status: PeriodStatus;
}

/** Exceptions of a period for one IES (`period_ies_configs`). */
export interface PeriodIesConfig extends BaseEntity {
  periodId: string;
  iesId: string;
  extendedDeadline: Date | null;
  extensionReason: string | null;
  closed: boolean;
  closedAt: Date | null;
  closingReason: string | null;
  closureRequestedAt: Date | null;
  closureRequestedById: string | null;
  closureRequestReason: string | null;
}

export const PERIOD_AUDIT_ENTITY = 'academic_periods';

export const ACADEMIC_PERIOD_OPENED_EVENT = 'academic-period.opened';
export const ACADEMIC_PERIOD_CLOSED_EVENT = 'academic-period.closed';
export const PERIOD_IES_CLOSED_EVENT = 'period-ies.closed';

export interface AcademicPeriodOpenedEvent {
  periodId: string;
  code: string;
  userId: string;
  openedAt: Date;
}

export interface AcademicPeriodClosedEvent {
  periodId: string;
  code: string;
  userId: string;
  closedAt: Date;
}

export interface PeriodIesClosedEvent {
  periodId: string;
  iesId: string;
  userId: string;
  closedAt: Date;
}
