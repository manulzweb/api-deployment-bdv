import type { BaseEntity } from '../../common/entities/base.entity.js';
import type {
  CondonationPlanStatus,
  DurationUnit,
  EvidenceStatus,
  TrafficLight,
} from '../../common/enums/index.js';

/**
 * Calendar day as `YYYY-MM-DD`. It mirrors a PostgreSQL `DATE` column and is
 * kept as text, so the day never shifts in Colombia (UTC-5).
 */
export type CalendarDate = string;

/** An activity the beneficiary commits to, chosen from the catalog. */
export interface PlanActivity {
  id: string;
  catalogItemId: string;
  /** Required when the catalog item is the "Other" option. */
  description: string | null;
  committedHours: number;
}

/**
 * Condonation plan (HU-15). It lives in the schema of its IES, so `iesId` is
 * resolved by the DAO from trusted data, never taken from the client.
 */
export interface CondonationPlan extends BaseEntity {
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  modality: string;
  year: number;
  objectives: string;
  description: string | null;
  durationValue: number;
  durationUnit: DurationUnit;
  /** Sum of the committed hours; empty only in rows loaded before HU-15. */
  intensityHours: number | null;
  startDate: CalendarDate;
  endDate: CalendarDate;
  status: CondonationPlanStatus;
  /** Observations of the last review or evaluation. */
  reviewNotes: string | null;
  version: number;
  rejectionCount: number;
  trafficLight: TrafficLight | null;
  createdById: string;
  approvedById: string | null;
  approvedAt: Date | null;
}

/**
 * Evidences linked to a plan, by review status. Read only: uploading and
 * reviewing evidences belongs to HU-16.
 */
export type EvidenceCounts = Record<EvidenceStatus, number>;

/**
 * A plan with its committed activities, the hours executed so far and the
 * count of its evidences.
 */
export interface CondonationPlanDetail extends CondonationPlan {
  activities: PlanActivity[];
  completedHours: number;
  evidenceCounts: EvidenceCounts;
}

/** Executed hours against committed hours (F9 step 7). */
export interface PlanProgress {
  completedHours: number;
  totalIntensityHours: number;
  completionPercentage: number;
}

/** Content of a plan that the operator writes and the versions freeze. */
export interface PlanContent {
  periodId: string;
  modality: string;
  year: number;
  objectives: string;
  description: string | null;
  durationValue: number;
  durationUnit: DurationUnit;
  intensityHours: number;
  startDate: CalendarDate;
  endDate: CalendarDate;
  activities: Array<Omit<PlanActivity, 'id'>>;
}

/** Immutable snapshot of a plan sent to review, with the review outcome. */
export interface PlanVersion {
  id: string;
  planId: string;
  version: number;
  /** IN_REVIEW until the review, then APPROVED or REJECTED. */
  status: CondonationPlanStatus;
  comment: string | null;
  /** Null when the stored snapshot predates HU-15 and has another shape. */
  content: PlanContent | null;
  submittedById: string;
  submittedAt: Date;
}

/** What the beneficiary actually did (F9 step 6). */
export interface ActivityExecution {
  id: string;
  planId: string;
  planActivityId: string;
  executedOn: CalendarDate;
  hours: number;
  description: string;
  createdAt: Date;
}

/** An execution together with the plan progress after recording it. */
export interface ExecutionRecord {
  execution: ActivityExecution;
  progress: PlanProgress;
}

/** Entry of the configurable activity catalog. */
export interface ActivityCatalogItem {
  id: string;
  name: string;
  /** The "Other" option: the activity needs a description. */
  isOther: boolean;
  active: boolean;
}
