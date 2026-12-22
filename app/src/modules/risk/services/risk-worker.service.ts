import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { describeError } from '../../../common/utils/error-details.js';
import { MAX_JOB_ATTEMPTS, RiskDao, type RiskJob } from '../dao/risk.dao.js';
import { RiskEngine } from './risk-engine.service.js';

const POLL_MS = 5000;
/** Jobs are leased in PostgreSQL. Crashes and failures release the lease by timeout. */
@Injectable()
export class RiskWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RiskWorker.name);
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  constructor(
    private readonly dao: RiskDao,
    private readonly engine: RiskEngine,
  ) {}
  onApplicationBootstrap() {
    this.timer = setInterval(() => {
      if (this.running) return;
      this.running = this.drain()
        .catch((error: unknown) => {
          this.logger.error(`Risk queue unavailable: ${describeError(error)}`);
        })
        .finally(() => {
          this.running = undefined;
        });
    }, POLL_MS);
    this.timer.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }
  async drain() {
    const jobs = await this.dao.pending();
    for (const job of jobs) {
      try {
        await this.engine.process(job);
      } catch (error) {
        await this.reportFailure(job, describeError(error));
      }
    }
  }
  private async reportFailure(job: RiskJob, reason: string) {
    const attempts = await this.dao.fail(job, reason);
    if (attempts === null) {
      this.logger.warn(`Risk job ${job.revision} was superseded: ${reason}`);
      return;
    }
    const message = `Risk job ${job.revision} failed, attempt ${attempts} of ${MAX_JOB_ATTEMPTS}: ${reason}`;
    if (attempts >= MAX_JOB_ATTEMPTS) {
      this.logger.error(message);
      return;
    }
    this.logger.warn(message);
  }
}
