import type { JobName } from '../../config/background-jobs.js';

export interface QueuedJob {
  name: JobName;
  /** A job with the same id that is waiting, running or retrying is kept. */
  id: string;
  data: object;
}

/**
 * Hands work to the worker process. PostgreSQL keeps what is pending, so a
 * queue that does not answer only delays the work and never throws.
 */
export abstract class JobQueue {
  abstract add(jobs: QueuedJob[]): Promise<void>;
}

/** A failure that trying again cannot fix. */
export class PermanentJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = PermanentJobError.name;
  }
}
