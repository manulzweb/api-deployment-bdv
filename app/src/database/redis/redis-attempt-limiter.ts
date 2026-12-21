import { randomUUID } from 'node:crypto';
import {
  AttemptLimiter,
  type AttemptResult,
  type AttemptWindow,
} from '../../common/ports/attempt-limiter.js';
import type { RedisConnection } from './redis-connection.js';

/** Sliding window log on a sorted set, atomic and on the clock of Redis. */
const HIT = `
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local window = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now - window)
local count = redis.call('ZCARD', KEYS[1])
local allowed = 0
if limit < 0 or count < limit then
  redis.call('ZADD', KEYS[1], now, ARGV[3])
  count = count + 1
  allowed = 1
end
redis.call('PEXPIRE', KEYS[1], window)
local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
return { allowed, count, math.ceil((tonumber(oldest[2] or now) + window - now) / 1000) }
`;

export class RedisAttemptLimiter extends AttemptLimiter {
  constructor(
    private readonly redis: RedisConnection,
    private readonly prefix: string,
  ) {
    super();
  }

  async hit(
    key: string,
    { windowSeconds, limit }: AttemptWindow,
  ): Promise<AttemptResult> {
    const [allowed, count, retryAfterSeconds] = (await this.redis.run(
      (client) =>
        client.eval(HIT, {
          keys: [this.prefix + key],
          arguments: [
            String(windowSeconds * 1_000),
            String(limit ?? -1),
            randomUUID(),
          ],
        }),
    )) as [number, number, number];
    return { allowed: allowed === 1, count, retryAfterSeconds };
  }

  async release(key: string): Promise<void> {
    await this.redis.run((client) => client.zPopMax(this.prefix + key));
  }

  async reset(key: string): Promise<void> {
    await this.redis.run((client) => client.del(this.prefix + key));
  }
}
