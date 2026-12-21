import type { AlertType } from '../../../common/enums/index.js';
import type { ReportWindow } from '../rules/sweep-rules.js';

export interface SweepTarget {
  iesId: string;
  periodId: string;
}

/** Why a student should have an open alert. */
export interface AlertCause {
  beneficiaryId: string;
  reason: string;
  /** When the cause arose: an alert a person closed after it stays closed. */
  since: Date;
}

export interface MissingSelfReport {
  beneficiaryId: string;
  windows: ReportWindow[];
}

export interface PeriodException {
  closed: boolean;
  extendedDeadline: Date | null;
}

/** Reads and writes of the alerts raised from missing records. */
export abstract class AlertSweepDao {
  /** IES that have a schema and are not inactive. */
  abstract institutions(): Promise<string[]>;
  abstract periodException(
    target: SweepTarget,
  ): Promise<PeriodException | null>;
  /** Tracked students whose sheet lacks a submitted cutoff. */
  abstract missingCutoffs(target: SweepTarget): Promise<string[]>;
  /** ACTIVE students without a report in some of the closed windows. */
  abstract missingSelfReports(
    target: SweepTarget,
    windows: ReportWindow[],
  ): Promise<MissingSelfReport[]>;
  /**
   * Opens one alert per cause that has none, and closes the open alerts of
   * that type and period whose student no longer has a cause.
   */
  abstract reconcile(
    target: SweepTarget,
    type: AlertType,
    causes: AlertCause[],
  ): Promise<void>;
}
