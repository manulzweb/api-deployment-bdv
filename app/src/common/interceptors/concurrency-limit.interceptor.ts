import {
  HttpException,
  HttpStatus,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { finalize, type Observable } from 'rxjs';

export interface ConcurrencyLimitOptions {
  /** Requests handled at the same time; one more is answered with 429. */
  capacity: number;
  /** Seconds sent in `Retry-After` with the 429. */
  retryAfterSeconds: number;
}

/**
 * Lets at most `capacity` requests run at the same time through the routes
 * that share one instance, and answers any other with 429 and `Retry-After`
 * right away: there is no queue. Listed before `FileInterceptor`, it decides
 * before multer reads the body, so a rejected upload is never buffered.
 *
 * The count lives in this process: with N instances the total is N times
 * `capacity`. A permit is returned once, when the handling ends however it
 * ends (response, error, a client that disconnects during the upload).
 */
export class ConcurrencyLimitInterceptor implements NestInterceptor {
  private active = 0;

  constructor(private readonly options: ConcurrencyLimitOptions) {
    assertPositiveInteger('capacity', options.capacity);
    assertPositiveInteger('retryAfterSeconds', options.retryAfterSeconds);
  }

  /** Requests holding a permit now. */
  get inUse(): number {
    return this.active;
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (this.active >= this.options.capacity) {
      context
        .switchToHttp()
        .getResponse<Response>()
        .setHeader('Retry-After', String(this.options.retryAfterSeconds));
      throw new HttpException(
        HttpException.createBody(
          'Too many uploads are being processed. Try again later.',
          'Too Many Requests',
          HttpStatus.TOO_MANY_REQUESTS,
        ),
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    this.active += 1;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      this.active -= 1;
    };
    try {
      return next.handle().pipe(finalize(release));
    } catch (error) {
      release();
      throw error;
    }
  }
}

function assertPositiveInteger(name: string, value: number): void {
  if (Number.isSafeInteger(value) && value > 0) return;
  throw new Error(`${name} must be a positive integer, got ${value}.`);
}
