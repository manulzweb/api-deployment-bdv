import { Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { JobQueue, type QueuedJob } from '../../common/ports/job-queue.js';
import { describeError } from '../../common/utils/error-details.js';
import { JOB_POLICIES, QueueName } from '../../config/background-jobs.js';
import {
  createQueueClient,
  jobOptions,
  queueOptions,
} from './queue-connection.js';

/** Longest a request waits for the queue. */
const ADD_TIMEOUT_MS = 500;

/** Adds the jobs to BullMQ, on Redis. */
export class BullJobQueue extends JobQueue implements OnModuleDestroy {
  private readonly logger = new Logger(BullJobQueue.name);
  private readonly client;
  private readonly queues: Record<QueueName, Queue>;

  constructor(url: string) {
    super();
    this.client = createQueueClient(url);
    this.queues = {
      [QueueName.BACKGROUND]: this.open(QueueName.BACKGROUND),
      [QueueName.REPORTS]: this.open(QueueName.REPORTS),
    };
  }

  async add(jobs: QueuedJob[]): Promise<void> {
    const added = Promise.all(
      Object.values(QueueName).map((name) => this.addTo(name, jobs)),
    );
    // It may still fail after the timeout, when nobody waits for it.
    added.catch(() => undefined);
    try {
      await Promise.race([added, rejectAfter(ADD_TIMEOUT_MS)]);
    } catch (error) {
      this.logger.warn(
        `${jobs.length} jobs not queued, the worker finds them later: ${describeError(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.isReady) {
      await Promise.all(
        Object.values(this.queues).map((queue) => queue.close()),
      );
    }
    if (this.client.isOpen) this.client.destroy();
  }

  private async addTo(queue: QueueName, jobs: QueuedJob[]): Promise<void> {
    const own = jobs.filter(({ name }) => JOB_POLICIES[name].queue === queue);
    if (own.length === 0) return;
    // Not addBulk: its transaction fails after Redis restarts, because BullMQ
    // does not load its scripts again there.
    await Promise.all(
      own.map(({ name, id, data }) =>
        this.queues[queue].add(name, data, { ...jobOptions(name), jobId: id }),
      ),
    );
  }

  private open(name: QueueName): Queue {
    const queue = new Queue(name, queueOptions(this.client));
    // The client already logs the outage; without a listener it would throw.
    queue.on('error', () => undefined);
    return queue;
  }
}

function rejectAfter(ms: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => reject(new Error('Queue timeout')), ms).unref();
  });
}
