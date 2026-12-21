import type { PageRows } from '../../../common/dto/page.js';
import type { PaginationQueryDto } from '../../../common/dto/pagination-query.dto.js';
import type {
  AcademicStatus,
  BeneficiaryStatus,
  CutoffGradeStatus,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  AcademicStatusView,
  CalendarDate,
  ConsolidatedTrackingItem,
  CutoffGrade,
  CutoffGradeHistoryEntry,
  EnglishRecord,
  TrackingRecord,
} from '../academic-tracking.types.js';

export class DuplicateTrackingRecordError extends Error {
  constructor(beneficiaryId: string, periodId: string) {
    super(
      `Tracking record already exists for beneficiary "${beneficiaryId}" in period "${periodId}".`,
    );
    this.name = DuplicateTrackingRecordError.name;
  }
}

export interface BeneficiaryTarget {
  id: string;
  iesId: string;
  programId: string;
  currentSemester: number;
  status: BeneficiaryStatus;
}

export interface TrackingRecordBundle {
  record: TrackingRecord;
  cutoffGrades: CutoffGrade[];
  englishRecord: EnglishRecord | null;
}

export interface NewTrackingRecord {
  iesId: string;
  beneficiaryId: string;
  periodId: string;
  programId: string;
  semester: number;
  versionId: string;
}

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

export interface ComputedTrackingUpdate {
  estimatedGrade: number | null;
  finalGrade: number | null;
  normalizedGrade: number | null;
  academicStatus: AcademicStatus | null;
  observations?: string | null;
}

export interface MetricsUpdate {
  attendancePct?: number | null;
  failedSubjects?: number | null;
  merits?: string | null;
  observations?: string | null;
  recommendations?: string | null;
  englishRecord?: {
    applies: boolean;
    grade: number | null;
    passed: boolean | null;
    languageLevel: string | null;
  };
  academicStatus: AcademicStatus | null;
}

export interface StatusUpdate {
  status: TrackingRecordStatus;
  returnComment?: string | null;
  closedAt?: Date | null;
}

export interface TrackingConsolidatedFilter {
  periodId?: string;
  iesId?: string;
  programId?: string;
  beneficiaryId?: string;
  status?: TrackingRecordStatus;
  academicStatus?: AcademicStatusView;
  search?: string;
}

export interface IesSchemaTarget {
  id: string;
  schemaName: string;
}

/** Persistence contract for student tracking records across IES schemas. */
export abstract class TrackingRecordDao {
  abstract findBeneficiaryTarget(
    beneficiaryId: string,
  ): Promise<BeneficiaryTarget | null>;

  abstract findById(id: string): Promise<TrackingRecordBundle | null>;

  /**
   * Loads the record inside `tx` and locks its row (`SELECT ... FOR UPDATE`)
   * until the transaction ends, so two writes to the same record (two cutoffs
   * saved at once) run one after the other instead of overwriting each other.
   */
  abstract findByIdInIesForUpdate(
    iesId: string,
    id: string,
    tx: Transaction,
  ): Promise<TrackingRecordBundle | null>;

  abstract findByBeneficiaryAndPeriod(
    iesId: string,
    beneficiaryId: string,
    periodId: string,
    tx?: Transaction,
  ): Promise<TrackingRecordBundle | null>;

  abstract create(
    data: NewTrackingRecord,
    tx?: Transaction,
  ): Promise<TrackingRecordBundle>;

  abstract createManyForPeriod(
    iesId: string,
    records: NewTrackingRecord[],
    tx?: Transaction,
  ): Promise<TrackingRecord[]>;

  abstract updateSemester(
    iesId: string,
    id: string,
    semester: number,
    tx?: Transaction,
  ): Promise<TrackingRecordBundle>;

  abstract findActiveBeneficiariesByIes(
    iesId: string,
  ): Promise<BeneficiaryTarget[]>;

  abstract findAllIesWithSchemas(): Promise<IesSchemaTarget[]>;

  abstract upsertCutoffGrade(
    params: UpsertCutoffGradeParams,
    tx: Transaction,
  ): Promise<CutoffGrade>;

  abstract correctCutoffGrade(
    params: CorrectCutoffGradeParams,
    tx: Transaction,
  ): Promise<CutoffGrade>;

  abstract updateComputedFields(
    iesId: string,
    id: string,
    data: ComputedTrackingUpdate,
    tx: Transaction,
  ): Promise<TrackingRecord>;

  abstract updateMetrics(
    iesId: string,
    id: string,
    data: MetricsUpdate,
    tx: Transaction,
  ): Promise<TrackingRecordBundle>;

  abstract updateStatus(
    iesId: string,
    id: string,
    data: StatusUpdate,
    tx: Transaction,
  ): Promise<TrackingRecord>;

  abstract findConsolidated(
    filter: TrackingConsolidatedFilter,
    pagination: PaginationQueryDto,
  ): Promise<PageRows<ConsolidatedTrackingItem>>;

  abstract findCutoffHistory(
    cutoffId: string,
  ): Promise<CutoffGradeHistoryEntry[]>;
}
