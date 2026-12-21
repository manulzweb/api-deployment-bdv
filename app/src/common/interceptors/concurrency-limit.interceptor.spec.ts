import {
  HttpStatus,
  type CallHandler,
  type ExecutionContext,
} from '@nestjs/common';
import { firstValueFrom, NEVER, of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ConcurrencyLimitInterceptor } from './concurrency-limit.interceptor.js';

const contextWith = (setHeader = vi.fn()) =>
  ({
    switchToHttp: () => ({ getResponse: () => ({ setHeader }) }),
  }) as unknown as ExecutionContext;

const handler = (handle: CallHandler['handle']): CallHandler => ({ handle });

const limited = () =>
  new ConcurrencyLimitInterceptor({ capacity: 2, retryAfterSeconds: 7 });

describe('ConcurrencyLimitInterceptor', () => {
  it('answers 429 with Retry-After once every permit is taken, without calling the route', () => {
    const interceptor = limited();
    interceptor
      .intercept(
        contextWith(),
        handler(() => NEVER),
      )
      .subscribe();
    interceptor
      .intercept(
        contextWith(),
        handler(() => NEVER),
      )
      .subscribe();
    const setHeader = vi.fn();
    const handle = vi.fn(() => of('never reached'));

    expect(() =>
      interceptor.intercept(contextWith(setHeader), handler(handle)),
    ).toThrow(
      expect.objectContaining({ status: HttpStatus.TOO_MANY_REQUESTS }),
    );
    expect(setHeader).toHaveBeenCalledWith('Retry-After', '7');
    expect(handle).not.toHaveBeenCalled();
    expect(interceptor.inUse).toBe(2);
  });

  it('returns the permit when the route answers', async () => {
    const interceptor = limited();

    await expect(
      firstValueFrom(
        interceptor.intercept(
          contextWith(),
          handler(() => of('done')),
        ),
      ),
    ).resolves.toBe('done');
    expect(interceptor.inUse).toBe(0);
  });

  it('returns the permit when the route fails', async () => {
    const interceptor = limited();
    const failure = new Error('upload aborted');

    await expect(
      firstValueFrom(
        interceptor.intercept(
          contextWith(),
          handler(() => throwError(() => failure)),
        ),
      ),
    ).rejects.toBe(failure);
    expect(interceptor.inUse).toBe(0);
  });

  it('returns the permit when the next handler throws before answering', () => {
    const interceptor = limited();
    const failure = new Error('broken handler');

    expect(() =>
      interceptor.intercept(
        contextWith(),
        handler(() => {
          throw failure;
        }),
      ),
    ).toThrow(failure);
    expect(interceptor.inUse).toBe(0);
  });

  it('returns the permit when the subscriber goes away before the answer', () => {
    const interceptor = limited();
    const subscription = interceptor
      .intercept(
        contextWith(),
        handler(() => NEVER),
      )
      .subscribe();
    expect(interceptor.inUse).toBe(1);

    subscription.unsubscribe();

    expect(interceptor.inUse).toBe(0);
  });

  it('accepts requests again after a saturation, and never returns a permit twice', () => {
    const interceptor = limited();
    const first = new Subject<string>();
    interceptor
      .intercept(
        contextWith(),
        handler(() => first),
      )
      .subscribe({ error: () => undefined });
    const second = interceptor
      .intercept(
        contextWith(),
        handler(() => NEVER),
      )
      .subscribe();
    expect(() =>
      interceptor.intercept(
        contextWith(),
        handler(() => NEVER),
      ),
    ).toThrow();

    first.error(new Error('client disconnected'));
    second.unsubscribe();
    second.unsubscribe();

    expect(interceptor.inUse).toBe(0);
    interceptor
      .intercept(
        contextWith(),
        handler(() => NEVER),
      )
      .subscribe();
    interceptor
      .intercept(
        contextWith(),
        handler(() => NEVER),
      )
      .subscribe();
    expect(interceptor.inUse).toBe(2);
  });

  it.each([
    [{ capacity: 0, retryAfterSeconds: 1 }, 'capacity'],
    [{ capacity: 1.5, retryAfterSeconds: 1 }, 'capacity'],
    [{ capacity: Number.NaN, retryAfterSeconds: 1 }, 'capacity'],
    [{ capacity: 1, retryAfterSeconds: -1 }, 'retryAfterSeconds'],
    [{ capacity: 1, retryAfterSeconds: Infinity }, 'retryAfterSeconds'],
  ])('rejects the configuration %o', (options, field) => {
    expect(() => new ConcurrencyLimitInterceptor(options)).toThrow(field);
  });
});
