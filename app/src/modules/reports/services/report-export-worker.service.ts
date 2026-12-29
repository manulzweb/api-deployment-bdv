import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  JobQueue,
  PermanentJobError,
} from '../../../common/ports/job-queue.js';
import { ReportFileStorage } from '../../../common/ports/report-file-storage.js';
import { describeError } from '../../../common/utils/error-details.js';
import { UserStatus } from '../../../common/enums/index.js';
import {
  REPORT_FRONTEND_PATH,
  REPORT_MAX_ATTEMPTS,
  REPORT_MAX_WAIT_MS,
  REPORT_ORPHAN_GRACE_MINUTES,
  REPORT_ORPHAN_SWEEP_INTERVAL_MS,
} from '../../../config/report-exports.js';
import { MailService } from '../../mail/mail.service.js';
import { ReportExportDao } from '../dao/report-export.dao.js';
import type { ReportExportLease, ReportRequester } from '../reports.types.js';
import { reportJob } from '../rules/report-job.js';
import {
  ReportAccessChangedError,
  ReportDataUnavailableError,
  ReportExportRunner,
  ReportLeaseLostError,
  ReportTooLargeError,
} from './report-export-runner.service.js';

const DEFAULT_FRONTEND_URL = 'http://localhost:5173';

/**
 * Generates the report exports (CA-3 of BDV-020). The queue decides when to
 * run and to retry; PostgreSQL keeps the state and a lease, so an export left
 * by a crash is queued again when its lease runs out.
 */
@Injectable()
export class ReportExportWorker {
  private readonly logger = new Logger(ReportExportWorker.name);
  private lastSweep = 0;

  constructor(
    private readonly exports: ReportExportDao,
    private readonly runner: ReportExportRunner,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    private readonly files: ReportFileStorage,
    private readonly queue: JobQueue,
  ) {}

  /**
   * Deletes the expired files and the orphan ones, fails the exports abandoned
   * by crashes and queues the ones Redis does not know about.
   */
  async maintain(): Promise<void> {
    await this.deleteFiles(await this.exports.expireOldFiles());
    await this.sweepOrphans();
    for (const abandoned of await this.exports.failAbandoned()) {
      this.logger.error(`Report ${abandoned.id} failed: worker stopped`);
      await this.notifyFailure(abandoned);
    }
    const waiting = await this.exports.findClaimableIds();
    if (waiting.length > 0) await this.queue.add(waiting.map(reportJob));
  }

  /** Throws when the export must be tried again. */
  async generate(exportId: string): Promise<void> {
    const lease = await this.exports.claim(exportId);
    if (!lease) return;
    try {
      const requester = await this.runner.run(lease);
      await this.notify(lease, requester);
    } catch (error) {
      await this.handleFailure(lease, error);
    }
  }

  /** A file that cannot be deleted is logged, never fatal: the sweep retries. */
  private async deleteFiles(ids: string[]): Promise<void> {
    for (const id of ids) {
      try {
        await this.files.remove(id);
      } catch (error) {
        this.logger.warn(
          `Report ${id} file not deleted: ${describeError(error)}`,
        );
      }
    }
  }

  /**
   * Deletes the files no READY export claims (a crash after writing, a
   * delivery whose delete failed). A recent file may belong to an export
   * being generated, so it is left alone. Runs at the start and then hourly.
   */
  private async sweepOrphans(): Promise<void> {
    const now = Date.now();
    if (now - this.lastSweep < REPORT_ORPHAN_SWEEP_INTERVAL_MS) return;
    this.lastSweep = now;
    try {
      const cutoff = now - REPORT_ORPHAN_GRACE_MINUTES * 60_000;
      const old = (await this.files.list())
        .filter(({ modifiedAt }) => modifiedAt.getTime() < cutoff)
        .map(({ exportId }) => exportId);
      const wanted = await this.exports.findReadyIds(old);
      await this.deleteFiles(old.filter((id) => !wanted.has(id)));
    } catch (error) {
      this.logger.warn(
        `Orphan report files not swept: ${describeError(error)}`,
      );
    }
  }

  private async handleFailure(
    lease: ReportExportLease,
    error: unknown,
  ): Promise<void> {
    // Another worker holds the export now: it finishes or fails it.
    if (error instanceof ReportLeaseLostError) {
      this.logger.warn(`Report ${lease.id} lease lost`);
      return;
    }
    // It waits for the IES to be back without using up attempts, but not for
    // ever: while it is active its owner cannot ask for another report.
    const waiting = error instanceof ReportDataUnavailableError;
    const age = Date.now() - lease.createdAt.getTime();
    if (waiting && age < REPORT_MAX_WAIT_MS) {
      await this.exports.release(lease, { refundAttempt: true });
      this.logger.warn(`Report ${lease.id} deferred: ${error.message}`);
      return;
    }
    const lostAccess = error instanceof ReportAccessChangedError;
    // Neither losing access nor a report too large passes by trying again.
    const permanent =
      lostAccess || waiting || error instanceof ReportTooLargeError;
    if (!permanent && lease.attempts < REPORT_MAX_ATTEMPTS) {
      await this.exports.release(lease);
      throw error;
    }
    await this.exports.markFailed(lease);
    this.logger.error(`Report ${lease.id} failed: ${describeError(error)}`);
    // Who lost access is not told about the report.
    if (!lostAccess) await this.notifyFailure(lease);
    throw new PermanentJobError(describeError(error));
  }

  /** Tells an active owner the export failed; a lost email is only logged. */
  private async notifyFailure(lease: ReportExportLease): Promise<void> {
    try {
      const requester = await this.exports.findRequester(lease.ownerId);
      if (requester?.status !== UserStatus.ACTIVE) return;
      await this.mail.sendReportFailedEmail(
        requester.email,
        requester.name,
        this.linkTo(lease.id),
      );
    } catch (error) {
      this.logger.warn(
        `Report ${lease.id} failure notification failed: ${describeError(error)}`,
      );
    }
  }

  private async notify(
    lease: ReportExportLease,
    requester: ReportRequester,
  ): Promise<void> {
    try {
      await this.mail.sendReportReadyEmail(
        requester.email,
        requester.name,
        this.linkTo(lease.id),
      );
    } catch (error) {
      // The file is ready and listed; a lost email must not fail the export.
      this.logger.warn(
        `Report ${lease.id} notification failed: ${describeError(error)}`,
      );
    }
  }

  /**
   * The screen of the export in the frontend: it asks for a session and
   * downloads the file with it, which a plain link to the API cannot do.
   */
  private linkTo(id: string): string {
    const base = this.config.get<string>('FRONTEND_URL', DEFAULT_FRONTEND_URL);
    return new URL(`${REPORT_FRONTEND_PATH}/${encodeURIComponent(id)}`, base)
      .href;
  }
}
