import { ConflictException } from '@nestjs/common';

/** A student with an open record would be held back when promotions run. */
export function assertNoPendingTracking(pending: number): void {
  if (pending === 0) return;
  throw new ConflictException(
    `The period cannot be closed: ${pending} active student(s) still have a tracking record that is not CLOSED.`,
  );
}
