import { createHmac } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { Logger } from '@nestjs/common';
import { APIError } from 'better-auth';
import type { AttemptLimiter } from '../../../common/ports/attempt-limiter.js';
import { MemoryAttemptLimiter } from '../../../common/utils/memory-attempt-limiter.js';
import {
  LOGIN_WINDOW_SECONDS,
  loginLimits,
} from '../../../config/rate-limits.js';

const DELAY_STEP_MS = 500;
const MAX_DELAY_MS = 5_000;

export interface LoginAttempt {
  email: string;
  ip: string;
}

/**
 * Brute force protection of the email sign-in, on every route that reaches it.
 * Failures count per account first, so a university behind one IP is not
 * locked out; successful sign-ins count as no failure.
 */
export class LoginThrottle {
  private readonly logger = new Logger(LoginThrottle.name);

  constructor(
    private readonly secret: string,
    private limiter: AttemptLimiter = new MemoryAttemptLimiter(),
  ) {}

  /** Replaces the in-memory counters with a shared store. */
  use(limiter: AttemptLimiter): void {
    this.limiter = limiter;
  }

  /** Reserves the attempt before the password is checked, so parallel ones count. */
  async assertAllowed({ email, ip }: LoginAttempt): Promise<void> {
    const limits = loginLimits();
    const window = { windowSeconds: LOGIN_WINDOW_SECONDS };
    await this.take(this.key('ip-requests', ip), limits.requestsPerIp);
    await this.take(this.emailKey(email), limits.failuresPerEmail);

    const { count } = await this.limiter.hit(
      this.key('ip-failures', ip),
      window,
    );
    const excess = count - limits.failuresPerIpBeforeDelay;
    if (excess > 0) await sleep(Math.min(excess * DELAY_STEP_MS, MAX_DELAY_MS));
  }

  async succeeded({ email, ip }: LoginAttempt): Promise<void> {
    await this.limiter.reset(this.emailKey(email));
    await this.limiter.release(this.key('ip-failures', ip));
  }

  failed({ email, ip }: LoginAttempt): void {
    this.logger.warn(
      `Failed sign-in (account ${this.digest(email.trim().toLowerCase())}, ip ${this.digest(ip)}).`,
    );
  }

  private async take(key: string, limit: number): Promise<void> {
    const { allowed, retryAfterSeconds } = await this.limiter.hit(key, {
      windowSeconds: LOGIN_WINDOW_SECONDS,
      limit,
    });
    if (allowed) return;
    this.logger.warn(`Sign-in blocked (${key}).`);
    throw new APIError(
      'TOO_MANY_REQUESTS',
      {
        message: 'Too many sign-in attempts. Try again later.',
        code: 'TOO_MANY_LOGIN_ATTEMPTS',
      },
      { 'Retry-After': String(retryAfterSeconds) },
    );
  }

  private emailKey(email: string): string {
    return this.key('email', email.trim().toLowerCase());
  }

  private key(scope: string, value: string): string {
    return `login:${scope}:${this.digest(value)}`;
  }

  /** Keys and logs never carry an email or an IP in clear text. */
  private digest(value: string): string {
    return createHmac('sha256', this.secret)
      .update(value)
      .digest('hex')
      .slice(0, 32);
  }
}
