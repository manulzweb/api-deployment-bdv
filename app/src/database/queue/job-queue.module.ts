import { Global, Module } from '@nestjs/common';
import { JobQueue } from '../../common/ports/job-queue.js';
import { BullJobQueue } from './bull-job-queue.js';

/** Without Redis nothing is queued: the work stays pending in PostgreSQL. */
class NoJobQueue extends JobQueue {
  async add(): Promise<void> {}
}

/** The queue lives in the Redis that never evicts and is written to disk. */
@Global()
@Module({
  providers: [
    {
      provide: JobQueue,
      useFactory: (): JobQueue => {
        const url = process.env['REDIS_SECURITY_URL'];
        return url ? new BullJobQueue(url) : new NoJobQueue();
      },
    },
  ],
  exports: [JobQueue],
})
export class JobQueueModule {}
