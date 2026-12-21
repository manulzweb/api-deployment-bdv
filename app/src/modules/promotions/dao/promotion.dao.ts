import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type {
  AcademicStatus,
  BeneficiaryStatus,
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  EvaluatedPromotionRule,
  Promotion,
  PromotionEvaluation,
  PromotionEvaluationItem,
  PromotionException,
  PromotionExceptionItem,
  PromotionItem,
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
  hasPromotion: boolean;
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

export interface CreatePromotionExceptionData {
  evaluationId: string;
  beneficiaryId: string;
  periodId: string;
  reason: string;
  requestedById: string;
  requestedAt: Date;
}

export interface ReviewPromotionExceptionData {
  status: PromotionExceptionStatus.APPROVED | PromotionExceptionStatus.REJECTED;
  reviewedById: string;
  reviewedAt: Date;
  reviewComment: string | null;
}

export interface CreatePromotionData {
  beneficiaryId: string;
  periodId: string;
  trackingRecordId: string | null;
  previousSemester: number;
  newSemester: number;
  result: PromotionResult;
  evaluatedRules: EvaluatedPromotionRule[];
  notes: string | null;
  registeredById: string;
  approvedById: string | null;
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

export interface PromotionExceptionFilter {
  iesId?: string;
  periodId?: string;
  beneficiaryId?: string;
  status?: PromotionExceptionStatus;
  search?: string;
}

export interface PromotionFilter {
  iesId?: string;
  periodId?: string;
  programId?: string;
  beneficiaryId?: string;
  result?: PromotionResult;
  search?: string;
}

export class DuplicatePromotionError extends Error {
  constructor(beneficiaryId: string, periodId: string) {
    super(
      `Promotion has already been executed for beneficiary "${beneficiaryId}" in period "${periodId}".`,
    );
    this.name = DuplicatePromotionError.name;
  }
}

export class DuplicatePromotionExceptionError extends Error {
  constructor(beneficiaryId: string, periodId: string) {
    super(
      `An exception request already exists for beneficiary "${beneficiaryId}" in period "${periodId}".`,
    );
    this.name = DuplicatePromotionExceptionError.name;
  }
}

/** Persistence contract for promotion evaluations, exceptions and executions across IES schemas. */
export abstract class PromotionDao {
  abstract findAllIesWithSchemas(): Promise<IesPromotionTarget[]>;

  abstract findEvaluationCandidatesInIes(
    iesId: string,
    periodId: string,
    beneficiaryIds?: string[],
  ): Promise<PromotionCandidateData[]>;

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

  abstract createExceptionInIes(
    iesId: string,
    data: CreatePromotionExceptionData,
    tx: Transaction,
  ): Promise<PromotionException>;

  abstract findExceptionById(
    id: string,
  ): Promise<PromotionExceptionItem | null>;

  abstract findExceptionForUpdate(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<PromotionException | null>;

  abstract findExceptionByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx?: Transaction,
  ): Promise<PromotionException | null>;

  abstract reviewExceptionInIes(
    iesId: string,
    id: string,
    data: ReviewPromotionExceptionData,
    tx: Transaction,
  ): Promise<PromotionException>;

  abstract findExceptionsConsolidated(
    filter: PromotionExceptionFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<PromotionExceptionItem>>;

  abstract createPromotionInIes(
    iesId: string,
    data: CreatePromotionData,
    tx: Transaction,
  ): Promise<Promotion>;

  abstract findPromotionByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx?: Transaction,
  ): Promise<Promotion | null>;

  abstract findPromotionById(id: string): Promise<PromotionItem | null>;

  abstract findPromotionsConsolidated(
    filter: PromotionFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<PromotionItem>>;
}
