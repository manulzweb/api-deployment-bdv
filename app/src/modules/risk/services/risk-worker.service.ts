import { IesDataUnavailableException } from '../../../common/exceptions/ies-data-unavailable.exception.js';
import { Injectable, Logger } from '@nestjs/common';
import {
  JobQueue,
  PermanentJobError,
} from '../../../common/ports/job-queue.js';
import { describeError } from '../../../common/utils/error-details.js';
import { JobName, RISK_MAX_ATTEMPTS } from '../../../config/background-jobs.js';
import { RiskDao, type RiskJob } from '../dao/risk.dao.js';
import { RiskEngine } from './risk-engine.service.js';

/**
 * The triggers of PostgreSQL write what must be recalculated in the same
 * transaction as the change. From there it goes to the queue, and stays in
 * PostgreSQL until it is evaluated.
 */
@Injectable()
export class RiskWorker {
  private readonly logger = new Logger(RiskWorker.name);
  constructor(
    private readonly dao: RiskDao,
    private readonly engine: RiskEngine,
    private readonly queue: JobQueue,
  ) {}
  /** Queues the pending evaluations; one already queued is not repeated. */
  async dispatch() {
    const jobs = await this.dao.pending();
    if (jobs.length === 0) return;
    await this.queue.add(
      jobs.map((job) => ({
        name: JobName.RISK_EVALUATION,
        id: job.revision,
        data: job,
      })),
    );
  }
  /** Throws when the evaluation must be tried again. */
  async evaluate(job: RiskJob) {
    try {
      await this.engine.process(job);
    } catch (error) {
      // Not an attempt: it stays pending and is queued again later.
      if (error instanceof IesDataUnavailableException) {
        this.logger.warn(`Risk job ${job.revision} deferred: ${error.message}`);
        return;
      }
      await this.countFailure(job, error);
    }
  }
  private async countFailure(job: RiskJob, error: unknown) {
    const reason = describeError(error);
    const attempts = await this.dao.fail(job, reason);
    if (attempts === null) {
      this.logger.warn(`Risk job ${job.revision} was superseded: ${reason}`);
      return;
    }
    if (attempts < RISK_MAX_ATTEMPTS) throw error;
    this.logger.error(
      `Risk job ${job.revision} failed, attempt ${attempts} of ${RISK_MAX_ATTEMPTS}: ${reason}`,
    );
    throw new PermanentJobError(reason);
  }
}
