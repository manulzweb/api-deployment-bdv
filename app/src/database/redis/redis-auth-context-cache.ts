import { Logger } from '@nestjs/common';
import type { AuthUser } from '../../common/decorators/auth-user.js';
import {
  AuthContextCache,
  type CachedAuthContext,
} from '../../common/ports/auth-context-cache.js';
import type { RedisConnection } from './redis-connection.js';

/** A request renews the entry this long; after it, the database is read again. */
const IDLE_MS = 30_000;
/** Longest life of an entry, however busy the user is. */
const MAX_AGE_MS = 300_000;
/** A changed user stays out of the cache this long. */
const MARK_MS = 30_000;
const VERSION_SECONDS = 3_600;

/** Returns the version, and the entry only when it is current and unmarked. */
const LOOKUP = `
if redis.call('EXISTS', KEYS[3]) == 1 then return { '', '' } end
local version = (redis.call('GET', KEYS[4]) or '0') .. '.' .. (redis.call('GET', KEYS[2]) or '0')
local raw = redis.call('GET', KEYS[1])
if not raw then return { version, '' } end
local entry = cjson.decode(raw)
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local left = math.min(tonumber(ARGV[1]), entry.until_ms - now)
if entry.version ~= version or left <= 0 then
  redis.call('DEL', KEYS[1])
  return { version, '' }
end
redis.call('PEXPIRE', KEYS[1], left)
return { version, raw }
`;

/** Stores the entry only if nothing changed since the lookup. */
const STORE = `
if redis.call('EXISTS', KEYS[3]) == 1 then return 0 end
local version = (redis.call('GET', KEYS[4]) or '0') .. '.' .. (redis.call('GET', KEYS[2]) or '0')
if version ~= ARGV[1] then return 0 end
local t = redis.call('TIME')
local now = t[1] * 1000 + math.floor(t[2] / 1000)
local until_ms = math.min(now + tonumber(ARGV[4]), tonumber(ARGV[5]))
local ttl = math.min(tonumber(ARGV[3]), until_ms - now)
if ttl <= 0 then return 0 end
local entry = cjson.encode({ version = version, until_ms = until_ms, user = ARGV[2] })
redis.call('SET', KEYS[1], entry, 'PX', ttl)
return 1
`;

/**
 * Lives in the security instance, which never evicts, so a version cannot be
 * lost while an entry of the same user survives.
 */
export class RedisAuthContextCache extends AuthContextCache {
  private readonly logger = new Logger(RedisAuthContextCache.name);
  /** A change could not be announced: everything cached is dropped on return. */
  private stale = false;

  constructor(
    private readonly redis: RedisConnection,
    private readonly prefix: string,
  ) {
    super();
    redis.onRecovery(() => void this.dropIfStale());
  }

  async lookup(userId: string, sessionId: string): Promise<CachedAuthContext> {
    await this.dropIfStale();
    if (this.stale) return miss();
    const keys = this.keys(userId, sessionId);
    const found = await this.redis
      .run((client) =>
        client.eval(LOOKUP, { keys, arguments: [String(IDLE_MS)] }),
      )
      .catch(() => null);
    const [version, raw] = (found ?? ['', '']) as [string, string];
    if (raw) {
      const { user } = JSON.parse(raw) as { user: string };
      return { user: JSON.parse(user) as AuthUser, store: () => done() };
    }
    if (!version) return miss();
    return {
      user: null,
      store: async (user, sessionExpiresAt) => {
        await this.redis
          .run((client) =>
            client.eval(STORE, {
              keys,
              arguments: [
                version,
                JSON.stringify(user),
                String(IDLE_MS),
                String(MAX_AGE_MS),
                String(sessionExpiresAt.getTime()),
              ],
            }),
          )
          .catch(() => null);
      },
    };
  }

  async changing(userId: string): Promise<void> {
    try {
      await this.redis.run((client) =>
        client
          .multi()
          .incr(this.versionKey(userId))
          .expire(this.versionKey(userId), VERSION_SECONDS)
          .set(this.markKey(userId), '1', {
            expiration: { type: 'PX', value: MARK_MS },
          })
          .exec(),
      );
    } catch {
      this.stale = true;
      this.logger.warn('A user change was not announced; dropping on return.');
    }
  }

  private async dropIfStale(): Promise<void> {
    if (!this.stale || !this.redis.healthy) return;
    await this.redis
      .run((client) => client.incr(`${this.prefix}auth:epoch`))
      .then(() => {
        this.stale = false;
      })
      .catch(() => null);
  }

  private keys(userId: string, sessionId: string): string[] {
    return [
      `${this.prefix}auth:context:${userId}:${sessionId}`,
      this.versionKey(userId),
      this.markKey(userId),
      `${this.prefix}auth:epoch`,
    ];
  }

  private versionKey(userId: string): string {
    return `${this.prefix}auth:version:${userId}`;
  }

  private markKey(userId: string): string {
    return `${this.prefix}auth:changing:${userId}`;
  }
}

const done = (): Promise<void> => Promise.resolve();
const miss = (): CachedAuthContext => ({ user: null, store: () => done() });
