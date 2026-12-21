import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { describeError } from '../../../common/utils/error-details.js';
import { RiskDao } from '../dao/risk.dao.js';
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
        this.logger.error(
          `Risk job ${job.revision} will retry: ${describeError(error)}`,
        );
      }
    }
  }
}
