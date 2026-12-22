import {
  Global,
  Inject,
  Injectable,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { AuthContextCache } from '../../common/ports/auth-context-cache.js';
import { ReadCache } from '../../common/ports/read-cache.js';
import {
  NoAuthContextCache,
  PassThroughReadCache,
} from '../../common/utils/pass-through-caches.js';
import { RedisAuthContextCache } from './redis-auth-context-cache.js';
import { RedisConnection } from './redis-connection.js';
import { RedisReadCache } from './redis-read-cache.js';

export const REDIS = Symbol('REDIS');

export interface Redis {
  /** Data that can be rebuilt; may evict. */
  cache: RedisConnection | null;
  /** Security counters and versions; never evicts. */
  security: RedisConnection | null;
}

/** Keys of one environment never meet those of another. */
export const redisKeyPrefix = (): string =>
  `bdv:${process.env['NODE_ENV'] ?? 'development'}:v1:`;

const connectionTo = (name: string, url: string | undefined) =>
  url ? new RedisConnection(name, url) : null;

@Injectable()
class RedisLifecycle implements OnModuleInit, OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onModuleInit(): Promise<void> {
    await Promise.all([
      this.redis.cache?.connect(),
      this.redis.security?.connect(),
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([
      this.redis.cache?.close(),
      this.redis.security?.close(),
    ]);
  }
}

/** Without REDIS_CACHE_URL or REDIS_SECURITY_URL the API runs on the database. */
@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      useFactory: (): Redis => ({
        cache: connectionTo('cache', process.env['REDIS_CACHE_URL']),
        security: connectionTo('security', process.env['REDIS_SECURITY_URL']),
      }),
    },
    RedisLifecycle,
    {
      provide: ReadCache,
      inject: [REDIS],
      useFactory: ({ cache }: Redis): ReadCache =>
        cache
          ? new RedisReadCache(cache, redisKeyPrefix())
          : new PassThroughReadCache(),
    },
    {
      provide: AuthContextCache,
      inject: [REDIS],
      useFactory: ({ security }: Redis): AuthContextCache =>
        security
          ? new RedisAuthContextCache(security, redisKeyPrefix())
          : new NoAuthContextCache(),
    },
  ],
  exports: [REDIS, ReadCache, AuthContextCache],
})
export class RedisModule {}
