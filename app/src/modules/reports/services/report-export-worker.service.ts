import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ReportFileStorage } from '../../../common/ports/report-file-storage.js';
import { describeError } from '../../../common/utils/error-details.js';
import { UserStatus } from '../../../common/enums/index.js';
import {
  REPORT_FRONTEND_PATH,
  REPORT_ORPHAN_GRACE_MINUTES,
  REPORT_ORPHAN_SWEEP_INTERVAL_MS,
  REPORT_POLL_INTERVAL_MS,
} from '../../../config/report-exports.js';
import { MailService } from '../../mail/mail.service.js';
import { ReportExportDao } from '../dao/report-export.dao.js';
import type { ReportExportLease, ReportRequester } from '../reports.types.js';
import { nextAttempt } from '../rules/retry-policy.js';
import {
  ReportAccessChangedError,
  ReportExportRunner,
  ReportLeaseLostError,
  ReportTooLargeError,
} from './report-export-runner.service.js';

const DEFAULT_FRONTEND_URL = 'http://localhost:5173';

/**
 * Background worker of the report exports (CA-3 of BDV-020). Exports are
 * leased in PostgreSQL, like the risk jobs: a crash releases the lease when
 * it runs out, so another worker takes the export again.
 */
@Injectable()
export class ReportExportWorker
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ReportExportWorker.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  private lastSweep = 0;

  constructor(
    private readonly exports: ReportExportDao,
    private readonly runner: ReportExportRunner,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    private readonly files: ReportFileStorage,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      if (this.running) return;
      this.running = this.drain()
        .catch((error: unknown) => {
          this.logger.error(
            `Report queue unavailable: ${describeError(error)}`,
          );
        })
        .finally(() => {
          this.running = undefined;
        });
    }, REPORT_POLL_INTERVAL_MS);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await this.running;
  }

  /**
   * Deletes the expired files and the orphan ones, fails the exports
   * abandoned by crashes and generates the next pending export.
   */
  async drain(): Promise<void> {
    await this.deleteFiles(await this.exports.expireOldFiles());
    await this.sweepOrphans();
    for (const abandoned of await this.exports.failAbandoned()) {
      this.logger.error(`Report ${abandoned.id} failed: worker stopped`);
      await this.notifyFailure(abandoned);
    }
    const lease = await this.exports.claimNext();
    if (!lease) return;
    await this.generate(lease);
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

  private async generate(lease: ReportExportLease): Promise<void> {
    const requester = await this.runOrFail(lease);
    if (!requester) return;
    await this.notify(lease, requester);
  }

  /**
   * The requester of a generated export, or null if it failed: then it is
   * queued again or, without attempts left, failed and its owner told.
   */
  private async runOrFail(
    lease: ReportExportLease,
  ): Promise<ReportRequester | null> {
    try {
      return await this.runner.run(lease);
    } catch (error) {
      await this.handleFailure(lease, error);
      return null;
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
    const lostAccess = error instanceof ReportAccessChangedError;
    // Neither losing access nor a report too large passes by trying again.
    const decision = nextAttempt(
      lease.attempts,
      lostAccess || error instanceof ReportTooLargeError,
    );
    if (decision.retry) {
      await this.exports.retryLater(lease, decision.delayMs);
      this.logger.warn(
        `Report ${lease.id} attempt ${lease.attempts} failed, retrying: ${describeError(error)}`,
      );
      return;
    }
    await this.exports.markFailed(lease);
    this.logger.error(`Report ${lease.id} failed: ${describeError(error)}`);
    // Who lost access is not told about the report.
    if (!lostAccess) await this.notifyFailure(lease);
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
