import type { CutoffGradeStatus } from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  CalendarDate,
  CutoffGrade,
  CutoffGradeHistoryEntry,
} from '../academic-tracking.types.js';

export interface UpsertCutoffGradeParams {
  trackingRecordId: string;
  componentId: string;
  grade: number | null;
  cumulativeGrade: number | null;
  progressPct: number | null;
  gradedOn: CalendarDate | null;
  notGraded: boolean;
  notGradedReason: string | null;
  notes: string | null;
  status: CutoffGradeStatus;
  registeredById: string | null;
  submittedAt: Date | null;
}

export interface CorrectCutoffGradeParams {
  cutoffGradeId: string;
  grade: number | null;
  cumulativeGrade: number | null;
  progressPct: number | null;
  gradedOn: CalendarDate | null;
  notGraded: boolean;
  notGradedReason: string | null;
  notes: string | null;
  correctionReason: string;
  registeredById: string;
  submittedAt: Date;
}

/** Persistence contract for the cutoff grades of a tracking record. */
export abstract class CutoffGradeDao {
  abstract upsertCutoffGrade(
    params: UpsertCutoffGradeParams,
    tx: Transaction,
  ): Promise<CutoffGrade>;

  abstract correctCutoffGrade(
    params: CorrectCutoffGradeParams,
    tx: Transaction,
  ): Promise<CutoffGrade>;

  abstract findCutoffHistory(
    cutoffId: string,
  ): Promise<CutoffGradeHistoryEntry[]>;
}
