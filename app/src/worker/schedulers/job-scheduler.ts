import type { Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { describeError } from '../../common/utils/error-details.js';
import { JOB_SCHEDULES } from '../../config/background-jobs.js';
import { jobOptions } from '../../database/queue/queue-connection.js';

/** Programs the jobs that repeat; a failure is logged and never thrown. */
export async function scheduleJobs(
  scheduler: Queue | undefined,
  logger: Logger,
): Promise<void> {
  try {
    for (const { name, everyMs } of JOB_SCHEDULES) {
      await scheduler?.upsertJobScheduler(
        name,
        { every: everyMs },
        { name, opts: jobOptions(name) },
      );
    }
  } catch (error) {
    logger.error(`Jobs not scheduled: ${describeError(error)}`);
  }
}
