import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type {
  AcademicStatus,
  BeneficiaryStatus,
  PromotionResult,
  PromotionClassification,
  PromotionExceptionStatus,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { PeriodState } from '../../../database/hold-period.js';
import type {
  EvaluatedPromotionRule,
  PromotionEvaluation,
  PromotionEvaluationItem,
} from '../promotions.types.js';

export interface IesPromotionTarget {
  id: string;
  name: string;
  schemaName: string;
}

interface CandidateTrackingData {
  id: string;
  versionId: string;
  status: TrackingRecordStatus;
  finalGrade: number | null;
  normalizedGrade: number | null;
  academicStatus: AcademicStatus | null;
  failedSubjects: number | null;
  attendancePct: number | null;
  englishPassed: boolean | null;
}

export interface PromotionCandidateData {
  iesId: string;
  beneficiaryId: string;
  beneficiaryName: string;
  documentNumber: string;
  beneficiaryStatus: BeneficiaryStatus;
  programId: string;
  programName: string;
  currentSemester: number;
  programDurationSemesters: number;
  tracking: CandidateTrackingData | null;
  /** Result already saved for the period, if the student was promoted. */
  promotionResult: PromotionResult | null;
}

export interface UpsertPromotionEvaluationData {
  beneficiaryId: string;
  periodId: string;
  trackingRecordId: string | null;
  currentSemester: number;
  programDurationSemesters: number;
  computedClassification: PromotionClassification;
  evaluatedRules: EvaluatedPromotionRule[];
}

export interface AdjustPromotionEvaluationData {
  effectiveClassification: PromotionClassification;
  manualAdjustmentReason: string;
  adjustedById: string;
  adjustedAt: Date;
}

export interface PromotionEvaluationFilter {
  iesId?: string;
  periodId?: string;
  programId?: string;
  beneficiaryId?: string;
  classification?: PromotionClassification;
  exceptionStatus?: PromotionExceptionStatus;
  pendingExecutionOnly?: boolean;
  search?: string;
}

/** Persistence contract for the evaluations before a promotion, across IES schemas. */
export abstract class PromotionEvaluationDao {
  abstract findAllIesWithSchemas(): Promise<IesPromotionTarget[]>;

  abstract findEvaluationCandidatesInIes(
    iesId: string,
    periodId: string,
    beneficiaryIds?: string[],
    tx?: Transaction,
  ): Promise<PromotionCandidateData[]>;

  /**
   * Holds the period (`FOR SHARE`) until `tx` ends. While it is closed its
   * sheets cannot change, and it cannot be reopened meanwhile.
   */
  abstract holdPeriod(
    target: { iesId: string; periodId: string },
    tx: Transaction,
  ): Promise<PeriodState>;

  /**
   * Makes the other runs of this IES and period wait until `tx` ends: an
   * evaluation that does not exist yet has no row to lock.
   */
  abstract lockEvaluationsInIes(
    iesId: string,
    periodId: string,
    tx: Transaction,
  ): Promise<void>;

  abstract upsertEvaluationInIes(
    iesId: string,
    data: UpsertPromotionEvaluationData,
    tx: Transaction,
  ): Promise<PromotionEvaluation>;

  abstract findEvaluationById(
    id: string,
  ): Promise<PromotionEvaluationItem | null>;

  abstract findEvaluationForUpdate(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<PromotionEvaluation | null>;

  abstract findEvaluationByBeneficiaryAndPeriodForUpdate(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx: Transaction,
  ): Promise<PromotionEvaluation | null>;

  abstract updateEvaluationAdjustment(
    iesId: string,
    id: string,
    data: AdjustPromotionEvaluationData,
    tx: Transaction,
  ): Promise<PromotionEvaluation>;

  abstract findEvaluationsConsolidated(
    filter: PromotionEvaluationFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<PromotionEvaluationItem>>;
}
