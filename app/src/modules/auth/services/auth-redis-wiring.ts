import {
  Inject,
  Injectable,
  Optional,
  type OnModuleInit,
} from '@nestjs/common';
import { AuthContextCache } from '../../../common/ports/auth-context-cache.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { FallbackAttemptLimiter } from '../../../database/redis/fallback-attempt-limiter.js';
import { PostgresAttemptLimiter } from '../../../database/redis/postgres-attempt-limiter.js';
import { RedisAttemptLimiter } from '../../../database/redis/redis-attempt-limiter.js';
import {
  REDIS,
  redisKeyPrefix,
  type Redis,
} from '../../../database/redis/redis.module.js';
import { LoginThrottle } from '../config/login-throttle.js';
import { SessionChangeHooks } from '../config/session-change-hooks.js';

/** Hands the shared stores to the parts built before the container. */
@Injectable()
export class AuthRedisWiring implements OnModuleInit {
  constructor(
    private readonly throttle: LoginThrottle,
    private readonly sessions: SessionChangeHooks,
    @Optional() @Inject(REDIS) private readonly redis?: Redis,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly cache?: AuthContextCache,
  ) {}

  onModuleInit(): void {
    if (this.cache) this.sessions.use(this.cache);
    if (!this.redis?.security || !this.prisma) return;
    this.throttle.use(
      new FallbackAttemptLimiter(
        new RedisAttemptLimiter(this.redis.security, redisKeyPrefix()),
        new PostgresAttemptLimiter(this.prisma),
      ),
    );
  }
}
