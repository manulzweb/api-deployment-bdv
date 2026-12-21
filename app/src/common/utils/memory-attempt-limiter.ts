import {
  AttemptLimiter,
  type AttemptResult,
  type AttemptWindow,
} from '../ports/attempt-limiter.js';

/** Keys kept before the expired ones are swept. */
const SWEEP_AT = 10_000;

interface Entry {
  times: number[];
  expiresAt: number;
}

/** Per process: the counters are lost on restart and not shared between instances. */
export class MemoryAttemptLimiter extends AttemptLimiter {
  private readonly entries = new Map<string, Entry>();

  hit(
    key: string,
    { windowSeconds, limit }: AttemptWindow,
  ): Promise<AttemptResult> {
    const now = Date.now();
    const windowMs = windowSeconds * 1_000;
    this.sweep(now);
    const times = (this.entries.get(key)?.times ?? []).filter(
      (time) => time > now - windowMs,
    );
    const allowed = limit === undefined || times.length < limit;
    if (allowed) times.push(now);
    this.entries.set(key, { times, expiresAt: now + windowMs });
    const retryAfterSeconds = Math.ceil(
      ((times[0] ?? now) + windowMs - now) / 1_000,
    );
    return Promise.resolve({ allowed, count: times.length, retryAfterSeconds });
  }

  release(key: string): Promise<void> {
    this.entries.get(key)?.times.pop();
    return Promise.resolve();
  }

  reset(key: string): Promise<void> {
    this.entries.delete(key);
    return Promise.resolve();
  }

  private sweep(now: number): void {
    if (this.entries.size < SWEEP_AT) return;
    for (const [key, { expiresAt }] of this.entries) {
      if (expiresAt <= now) this.entries.delete(key);
    }
  }
}
