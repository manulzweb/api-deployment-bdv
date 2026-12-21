import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { ReportExportQueryDto } from '../dto/report-export-query.dto.js';
import type {
  ReportExport,
  ReportExportLease,
  ReportExportWithFile,
  ReportFile,
  ReportFilters,
  ReportOwner,
  ReportRequester,
} from '../reports.types.js';

/** Storage of the requested exports and their files (public.report_exports). */
export abstract class ReportExportDao {
  /** Saves a PENDING export. Null when the owner already has one pending or running. */
  abstract create(
    owner: ReportOwner,
    filters: ReportFilters,
  ): Promise<ReportExport | null>;

  /** The owner's exports, newest first. */
  abstract list(
    owner: ReportOwner,
    query: ReportExportQueryDto,
  ): Promise<{ data: ReportExport[]; total: number }>;

  /** One export of the owner, or null. */
  abstract findOwned(
    id: string,
    owner: ReportOwner,
  ): Promise<ReportExport | null>;

  /** One export of the owner with its file, if the file is still kept. */
  abstract findOwnedWithFile(
    id: string,
    owner: ReportOwner,
  ): Promise<ReportExportWithFile | null>;

  /** Deletes the files whose download time is over and marks them EXPIRED. */
  abstract expireOldFiles(): Promise<void>;

  /**
   * Takes the oldest pending export whose wait is over, or one whose lease
   * ran out with attempts left, and counts the attempt.
   */
  abstract claimNext(): Promise<ReportExportLease | null>;

  /**
   * Marks FAILED the exports whose lease ran out without attempts left (the
   * worker crashed every time) and returns them.
   */
  abstract failAbandoned(): Promise<ReportExportLease[]>;

  /** Marks the export FAILED if this worker still holds it. */
  abstract markFailed(lease: ReportExportLease): Promise<void>;

  /** Puts the export back in the queue, after a wait, if this worker holds it. */
  abstract retryLater(lease: ReportExportLease, delayMs: number): Promise<void>;

  /** The current data of the user who asked for the export. */
  abstract findRequester(
    userId: string,
    tx?: Transaction,
  ): Promise<ReportRequester | null>;

  /** Stores the file and marks the export READY. False if the lease was lost. */
  abstract markReady(
    lease: ReportExportLease,
    file: ReportFile,
    tx: Transaction,
  ): Promise<boolean>;
}
