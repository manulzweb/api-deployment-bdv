import { vi } from 'vitest';

/** A date before the 2027 periods of the tests, so none of them has expired. */
export const BEFORE_2027_PERIODS = new Date('2026-12-15T15:00:00Z');

const RealDate = Date;

/**
 * Moves the clock of a test file to `start`. Only `Date` changes, and it keeps
 * running: a frozen clock, or one that advances in steps, would give the same
 * date to consecutive records and lose their order.
 */
export function startClockAt(start: Date): void {
  const offset = start.getTime() - RealDate.now();
  const now = () => RealDate.now() + offset;
  vi.stubGlobal(
    'Date',
    new Proxy(RealDate, {
      construct: (target, args: unknown[], newTarget): Date =>
        Reflect.construct(
          target,
          args.length > 0 ? args : [now()],
          newTarget,
        ) as Date,
      get: (target, key): unknown =>
        key === 'now' ? now : Reflect.get(target, key),
    }),
  );
}

/** Goes back to the real clock. */
export function stopClock(): void {
  vi.unstubAllGlobals();
}
