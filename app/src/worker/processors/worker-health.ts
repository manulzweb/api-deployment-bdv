import { Logger } from '@nestjs/common';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describeError } from '../../common/utils/error-details.js';

/** Touched while the worker can take jobs; the container healthcheck reads it. */
export const WORKER_HEARTBEAT = join(tmpdir(), 'bdv-worker.ok');
const BEAT_MS = 30_000;
/** A failing queue repeats its error on every attempt: one line per minute. */
const REPEAT_AFTER_MS = 60_000;

/** Makes the errors of the queues visible and says whether the worker is alive. */
export class WorkerHealth {
  private readonly logger = new Logger(WorkerHealth.name);
  private readonly reported = new Map<string, number>();
  private timer?: NodeJS.Timeout;

  constructor(private readonly file: string = WORKER_HEARTBEAT) {}

  /** BullMQ reports here what it cannot attach to a job: scripts, memory, ACL. */
  report(source: string, error: unknown): void {
    const line = `Queue ${source}: ${describeError(error)}`;
    const now = Date.now();
    if (now - (this.reported.get(line) ?? -Infinity) < REPEAT_AFTER_MS) return;
    this.reported.set(line, now);
    this.logger.error(line);
  }

  /** `alive` must fail or resolve false when no job can be taken. */
  start(alive: () => Promise<boolean>): void {
    const beat = () => this.beat(alive);
    this.timer = setInterval(() => void beat(), BEAT_MS);
    this.timer.unref();
    void beat();
  }

  stop(): void {
    clearInterval(this.timer);
  }

  async beat(alive: () => Promise<boolean>): Promise<void> {
    try {
      if (await alive()) await writeFile(this.file, new Date().toISOString());
    } catch (error) {
      // No beat: the healthcheck fails once the file is old.
      this.report('health', error);
    }
  }
}
