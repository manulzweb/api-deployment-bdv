import type {
  AcademicStatus,
  BeneficiaryStatus,
  TrackingRecordStatus,
} from '../../../common/enums/index.js';
import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type {
  CutoffGrade,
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

export interface IesSchemaTarget {
  id: string;
  schemaName: string;
}

/** Persistence contract for student tracking records across IES schemas. */
export abstract class TrackingRecordDao {
  abstract findBeneficiaryTarget(
    beneficiaryId: string,
  ): Promise<BeneficiaryTarget | null>;

  /**
   * Holds the period (`FOR SHARE`) until `tx` ends, so it does not close
   * meanwhile. `false` if it is not open for the IES. Every write of a sheet
   * calls it before locking the sheet.
   */
  abstract holdOpenPeriod(
    target: { iesId: string; periodId: string },
    tx: Transaction,
  ): Promise<boolean>;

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

  abstract findAllIesWithSchemas(): Promise<IesSchemaTarget[]>;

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
}
