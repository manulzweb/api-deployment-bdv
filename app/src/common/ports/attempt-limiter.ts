export interface AttemptWindow {
  windowSeconds: number;
  /** Attempts allowed in the window; without it they are only counted. */
  limit?: number;
}

export interface AttemptResult {
  allowed: boolean;
  /** Attempts in the window, this one included when it was allowed. */
  count: number;
  retryAfterSeconds: number;
}

/** Sliding window of attempts per key. */
export abstract class AttemptLimiter {
  /** Records one attempt, unless the window is already full. */
  abstract hit(key: string, window: AttemptWindow): Promise<AttemptResult>;
  /** Takes back the latest attempt of the key. */
  abstract release(key: string): Promise<void>;
  abstract reset(key: string): Promise<void>;
}
