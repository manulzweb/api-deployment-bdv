import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientThrottlerGuard } from '../common/guards/client-throttler.guard.js';

/** Load after authentication so the verified account owns its quota. */
@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 1_000, limit: 100 }])],
  providers: [{ provide: APP_GUARD, useClass: ClientThrottlerGuard }],
})
export class RateLimitModule {}
