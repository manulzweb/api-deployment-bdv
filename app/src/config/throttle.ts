import { Module, type ExecutionContext } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientThrottlerGuard } from '../common/guards/client-throttler.guard.js';
import { userRequestsPerMinute } from './rate-limits.js';

const isSignedIn = (context: ExecutionContext): boolean =>
  Boolean(context.switchToHttp().getRequest<{ user?: unknown }>().user);

/** Load after authentication so the verified account owns its quota. */
@Module({
  imports: [
    ThrottlerModule.forRoot([
      {
        // An account has its own quota per minute; anonymous clients, per IP and second.
        ttl: (context) => (isSignedIn(context) ? 60_000 : 1_000),
        limit: (context) =>
          isSignedIn(context) ? userRequestsPerMinute() : 100,
      },
    ]),
  ],
  providers: [{ provide: APP_GUARD, useClass: ClientThrottlerGuard }],
})
export class RateLimitModule {}
