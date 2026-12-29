import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Queue, UnrecoverableError, Worker, type Job } from 'bullmq';
import { PermanentJobError } from '../../common/ports/job-queue.js';
import { describeError } from '../../common/utils/error-details.js';
import {
  JOB_POLICIES,
  JobName,
  QUEUE_CONCURRENCY,
  QueueName,
} from '../../config/background-jobs.js';
import {
  createQueueClient,
  queueOptions,
  type QueueClient,
} from '../../database/queue/queue-connection.js';
import { TrackingSweep } from '../../modules/academic-tracking/services/tracking-sweep.service.js';
import { AlertSweep } from '../../modules/notifications/alert-sweep.service.js';
import { ReportExportWorker } from '../../modules/reports/services/report-export-worker.service.js';
import type { RiskJob } from '../../modules/risk/dao/risk.dao.js';
import { RiskWorker } from '../../modules/risk/services/risk-worker.service.js';

import { scheduleJobs } from '../schedulers/job-scheduler.js';
import { WorkerHealth } from './worker-health.js';

/** Time a job keeps its lock without renewing it; then it counts as lost. */
const LOCK_MS = 60_000;
/** Wait before asking for jobs again after Redis fails. */
const RECOVERY_DELAY_MS = 2_000;

/** Runs the jobs of the queues. */
@Injectable()
export class BackgroundWorker
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(BackgroundWorker.name);
  private readonly handlers: Record<JobName, (data: unknown) => Promise<void>>;
  private client?: QueueClient;
  private scheduler?: Queue;
  private workers: Worker[] = [];
  private readonly health = new WorkerHealth();

  constructor(
    alerts: AlertSweep,
    risk: RiskWorker,
    reports: ReportExportWorker,
    tracking: TrackingSweep,
  ) {
    this.handlers = {
      [JobName.ALERT_NOTICES]: () => alerts.announce(),
      [JobName.ALERT_DETECTION]: () => alerts.detect(),
      [JobName.RISK_DISPATCH]: () => risk.dispatch(),
      [JobName.RISK_EVALUATION]: (data) => risk.evaluate(data as RiskJob),
      [JobName.REPORT_MAINTENANCE]: () => reports.maintain(),
      [JobName.TRACKING_GENERATION]: () => tracking.generateMissing(),
      [JobName.REPORT_GENERATION]: (data) =>
        reports.generate((data as { exportId: string }).exportId),
    };
  }

  onApplicationBootstrap(): void {
    const url = process.env['REDIS_SECURITY_URL'];
    if (!url) throw new Error('The worker needs REDIS_SECURITY_URL.');
    this.client = createQueueClient(url);
    // On every connection: BullMQ does not resume the schedules after Redis
    // restarts, and an empty Redis has lost them.
    this.client.on(
      'ready',
      () => void scheduleJobs(this.scheduler, this.logger),
    );
    const options = queueOptions(this.client);
    this.scheduler = new Queue(QueueName.BACKGROUND, options);
    this.scheduler.on('error', (error) =>
      this.health.report('scheduler', error),
    );
    this.workers = Object.values(QueueName).map((name) => {
      const worker = new Worker(name, (job) => this.run(job), {
        ...options,
        concurrency: QUEUE_CONCURRENCY[name],
        lockDuration: LOCK_MS,
        runRetryDelay: RECOVERY_DELAY_MS,
      });
      worker.on('error', (error) => this.health.report(name, error));
      return worker;
    });
    this.health.start(() => this.canTakeJobs());
  }

  /** Waits for the running jobs; the others stay in the queue. */
  async onModuleDestroy(): Promise<void> {
    this.health.stop();
    await Promise.all(this.workers.map((worker) => worker.close()));
    if (this.client?.isReady) await this.scheduler?.close();
    if (this.client?.isOpen) this.client.destroy();
  }

  private async canTakeJobs(): Promise<boolean> {
    if (!this.client?.isReady) return false;
    await this.client.ping();
    return this.workers.every((worker) => worker.isRunning());
  }

  private async run(job: Job): Promise<void> {
    const name = job.name as JobName;
    try {
      await this.handlers[name](job.data);
    } catch (error) {
      this.logger.warn(
        `Job ${name} failed, attempt ${job.attemptsMade + 1} of ${JOB_POLICIES[name].attempts}: ${describeError(error)}`,
      );
      if (error instanceof PermanentJobError) {
        throw new UnrecoverableError(error.message);
      }
      throw error;
    }
  }
}
