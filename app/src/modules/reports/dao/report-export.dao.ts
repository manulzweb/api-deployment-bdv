import type { Transaction } from '../../../common/ports/transaction-runner.js';
import type { ReportExportQueryDto } from '../dto/report-export-query.dto.js';
import type {
  ReportExport,
  ReportExportLease,
  ReportExportForDownload,
  ReportFilters,
  ReportOwner,
  ReportRequester,
} from '../reports.types.js';

/** Storage of the requested exports (public.report_exports); the files live in ReportFileStorage. */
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

  /** One export of the owner and whether its file can still be downloaded. */
  abstract findOwnedForDownload(
    id: string,
    owner: ReportOwner,
  ): Promise<ReportExportForDownload | null>;

  /**
   * Marks EXPIRED the exports whose download time is over and returns their
   * ids, so their files are deleted.
   */
  abstract expireOldFiles(): Promise<string[]>;

  /** Marks DELIVERED a READY export whose file was served. */
  abstract markDelivered(id: string): Promise<void>;

  /** Of these ids, the ones of exports still READY (their file is wanted). */
  abstract findReadyIds(ids: string[]): Promise<Set<string>>;

  /**
   * Takes a pending export, or one whose lease ran out with attempts left, and
   * counts the attempt. Null when it is finished or another worker holds it.
   */
  abstract claim(id: string): Promise<ReportExportLease | null>;

  /** The ids of the exports `claim` would take, oldest first. */
  abstract findClaimableIds(): Promise<string[]>;

  /**
   * Marks FAILED the exports whose lease ran out without attempts left (the
   * worker crashed every time) and returns them.
   */
  abstract failAbandoned(): Promise<ReportExportLease[]>;

  /** Marks the export FAILED if this worker still holds it. */
  abstract markFailed(lease: ReportExportLease): Promise<void>;

  /** Leaves the export PENDING for the next attempt if this worker holds it. */
  abstract release(
    lease: ReportExportLease,
    options?: { refundAttempt: boolean },
  ): Promise<void>;

  /** The current data of the user who asked for the export. */
  abstract findRequester(
    userId: string,
    tx?: Transaction,
  ): Promise<ReportRequester | null>;

  /** Marks the export READY with its row count. False if the lease was lost. */
  abstract markReady(
    lease: ReportExportLease,
    rowCount: number,
    tx: Transaction,
  ): Promise<boolean>;
}
