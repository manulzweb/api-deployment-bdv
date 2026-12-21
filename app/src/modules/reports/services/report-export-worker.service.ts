import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describeError } from '../../../common/utils/error-details.js';
import { REPORT_POLL_INTERVAL_MS } from '../../../config/report-exports.js';
import { MailService } from '../../mail/mail.service.js';
import { ReportExportDao } from '../dao/report-export.dao.js';
import { ReportExportMapper } from '../mapper/report-export.mapper.js';
import type { ReportExportLease, ReportRequester } from '../reports.types.js';
import { ReportExportRunner } from './report-export-runner.service.js';

const DEFAULT_API_URL = 'http://localhost:3000';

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

  constructor(
    private readonly exports: ReportExportDao,
    private readonly runner: ReportExportRunner,
    private readonly mail: MailService,
    private readonly config: ConfigService,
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

  /** Deletes the expired files and generates the next pending export. */
  async drain(): Promise<void> {
    await this.exports.expireOldFiles();
    const lease = await this.exports.claimNext();
    if (!lease) return;
    await this.generate(lease);
  }

  private async generate(lease: ReportExportLease): Promise<void> {
    const requester = await this.runOrFail(lease);
    if (!requester) return;
    await this.notify(lease, requester);
  }

  /** The requester of a generated export, or null if it failed. */
  private async runOrFail(
    lease: ReportExportLease,
  ): Promise<ReportRequester | null> {
    try {
      return await this.runner.run(lease);
    } catch (error) {
      await this.exports.markFailed(lease);
      this.logger.error(`Report ${lease.id} failed: ${describeError(error)}`);
      return null;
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

  private linkTo(id: string): string {
    const base = this.config.get<string>('BETTER_AUTH_URL', DEFAULT_API_URL);
    return new URL(ReportExportMapper.filePath(id), base).href;
  }
}
