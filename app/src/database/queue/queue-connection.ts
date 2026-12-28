import { Logger } from '@nestjs/common';
import type { JobsOptions, QueueOptions } from 'bullmq';
import { createClient } from 'redis';
import { describeError } from '../../common/utils/error-details.js';
import { JOB_POLICIES, type JobName } from '../../config/background-jobs.js';
import { redisKeyPrefix } from '../redis/redis.module.js';

const MAX_RECONNECT_DELAY_MS = 5_000;

/** The client the queues of one process share; it reconnects on its own. */
export function createQueueClient(url: string) {
  const logger = new Logger('Redis:queue');
  let degraded = false;
  const client = createClient({
    url,
    socket: {
      reconnectStrategy: (retries) =>
        Math.min(2 ** retries * 50, MAX_RECONNECT_DELAY_MS),
    },
  });
  // Every attempt to reconnect emits an error: one line per outage is enough.
  client.on('error', (error: unknown) => {
    if (!degraded) logger.warn(`Degraded: ${describeError(error)}`);
    degraded = true;
  });
  client.on('ready', () => {
    if (degraded) logger.log('Recovered.');
    degraded = false;
  });
  return client;
}

export type QueueClient = ReturnType<typeof createQueueClient>;

export function queueOptions(connection: QueueClient): QueueOptions {
  return {
    connection,
    prefix: `${redisKeyPrefix()}queue`,
    // The version check needs INFO, which the Redis user may not run.
    skipVersionCheck: true,
  };
}

/** Finished jobs leave no trace: PostgreSQL and the logs keep the outcome. */
export function jobOptions(name: JobName): JobsOptions {
  const { priority, attempts, backoffMs } = JOB_POLICIES[name];
  return {
    priority,
    attempts,
    backoff: { type: 'exponential', delay: backoffMs },
    removeOnComplete: true,
    removeOnFail: true,
  };
}
