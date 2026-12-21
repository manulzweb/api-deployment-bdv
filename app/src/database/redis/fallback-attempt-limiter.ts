import {
  AttemptLimiter,
  type AttemptResult,
  type AttemptWindow,
} from '../../common/ports/attempt-limiter.js';

/**
 * Redis first, PostgreSQL when it fails. For one window after a failure both
 * are consulted and the stricter answer wins, so coming back to Redis does not
 * hand out a fresh window.
 */
export class FallbackAttemptLimiter extends AttemptLimiter {
  private failedAt = 0;

  constructor(
    private readonly primary: AttemptLimiter,
    private readonly fallback: AttemptLimiter,
  ) {
    super();
  }

  async hit(key: string, window: AttemptWindow): Promise<AttemptResult> {
    const first = await this.primary.hit(key, window).catch(() => null);
    if (!first) {
      this.failedAt = Date.now();
      return this.fallback.hit(key, window);
    }
    if (Date.now() - this.failedAt >= window.windowSeconds * 1_000) {
      return first;
    }
    const second = await this.fallback.hit(key, window);
    return {
      allowed: first.allowed && second.allowed,
      count: Math.max(first.count, second.count),
      retryAfterSeconds: Math.max(
        first.retryAfterSeconds,
        second.retryAfterSeconds,
      ),
    };
  }

  async release(key: string): Promise<void> {
    await this.both((limiter) => limiter.release(key));
  }

  async reset(key: string): Promise<void> {
    await this.both((limiter) => limiter.reset(key));
  }

  private async both(
    work: (limiter: AttemptLimiter) => Promise<void>,
  ): Promise<void> {
    await work(this.primary).catch(() => {
      this.failedAt = Date.now();
    });
    if (this.failedAt) await work(this.fallback);
  }
}
