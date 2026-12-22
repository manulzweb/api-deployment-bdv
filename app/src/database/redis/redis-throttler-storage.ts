import type { ThrottlerStorage } from '@nestjs/throttler';
import type { RedisConnection } from './redis-connection.js';

/** Sliding window counter: the previous window weighs by what is left of it. */
const INCREMENT = `
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local ttl = tonumber(ARGV[1])
local window = math.floor(now / ttl)
local current = KEYS[1] .. ':' .. window
local count = redis.call('INCR', current)
redis.call('PEXPIRE', current, ttl * 2)
local previous = tonumber(redis.call('GET', KEYS[1] .. ':' .. (window - 1)) or '0')
local left = ttl - (now % ttl)
return { count + math.floor(previous * left / ttl), math.ceil(left / 1000) }
`;

type Increment = ThrottlerStorage['increment'];

/** Shared request counters; per process while Redis is down. */
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(
    private readonly redis: RedisConnection,
    private readonly prefix: string,
    private readonly fallback: ThrottlerStorage,
  ) {}

  async increment(...args: Parameters<Increment>): ReturnType<Increment> {
    const [key, ttl, limit, , name] = args;
    try {
      const [totalHits, seconds] = (await this.redis.run((client) =>
        client.eval(INCREMENT, {
          keys: [`${this.prefix}ratelimit:${name}:${key}`],
          arguments: [String(ttl)],
        }),
      )) as [number, number];
      const isBlocked = totalHits > limit;
      return {
        totalHits,
        timeToExpire: seconds,
        isBlocked,
        timeToBlockExpire: isBlocked ? seconds : 0,
      };
    } catch {
      return this.fallback.increment(...args);
    }
  }
}
