import type { ThrottlerModuleOptions } from '@nestjs/throttler';

/** 20 requests per minute and client unless a route sets its own limit. */
export const throttleConfig: ThrottlerModuleOptions = [
  { ttl: 60_000, limit: 20 },
];
