import { Module, type ExecutionContext } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerStorageService } from '@nestjs/throttler';
import {
  REDIS,
  redisKeyPrefix,
  type Redis,
} from '../database/redis/redis.module.js';
import { RedisThrottlerStorage } from '../database/redis/redis-throttler-storage.js';
import { ClientThrottlerGuard } from '../common/guards/client-throttler.guard.js';
import { userRequestsPerMinute } from './rate-limits.js';

const isSignedIn = (context: ExecutionContext): boolean =>
  Boolean(context.switchToHttp().getRequest<{ user?: unknown }>().user);

/** Load after authentication so the verified account owns its quota. */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [{ token: REDIS, optional: true }],
      useFactory: (redis?: Redis) => ({
        throttlers: [
          {
            // An account has its own quota per minute; anonymous clients, per IP and second.
            ttl: (context: ExecutionContext) =>
              isSignedIn(context) ? 60_000 : 1_000,
            limit: (context: ExecutionContext) =>
              isSignedIn(context) ? userRequestsPerMinute() : 100,
          },
        ],
        storage: redis?.security
          ? new RedisThrottlerStorage(
              redis.security,
              redisKeyPrefix(),
              new ThrottlerStorageService(),
            )
          : undefined,
      }),
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ClientThrottlerGuard }],
})
export class RateLimitModule {}
