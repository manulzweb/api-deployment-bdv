import type { QueuedJob } from '../../../common/ports/job-queue.js';
import { JobName } from '../../../config/background-jobs.js';

/** The job that generates one export; its id keeps it from being queued twice. */
export function reportJob(exportId: string): QueuedJob {
  return {
    name: JobName.REPORT_GENERATION,
    id: exportId,
    data: { exportId },
  };
}
