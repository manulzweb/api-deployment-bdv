import { createHash } from 'node:crypto';
import { deserialize, serialize } from 'node:v8';
import { Logger } from '@nestjs/common';
import { ReadCache, type CacheEntry } from '../../common/ports/read-cache.js';
import type { RedisConnection } from './redis-connection.js';

/** Entries expire up to 10 % early, so they do not all expire together. */
const JITTER = 0.1;
const STATS_EVERY = 1_000;

export class RedisReadCache extends ReadCache {
  private readonly logger = new Logger(RedisReadCache.name);
  private readonly loading = new Map<string, Promise<unknown>>();
  private hits = 0;
  private misses = 0;

  constructor(
    private readonly redis: RedisConnection,
    private readonly prefix: string,
  ) {
    super();
  }

  async getOrLoad<T>(entry: CacheEntry, load: () => Promise<T>): Promise<T> {
    // The version is read first: a value loaded before an invalidation is
    // stored under the old version, where nobody looks again.
    const key = await this.versionedKey(entry).catch(() => null);
    if (!key) return load();

    const cached = await this.redis
      .run((client) => client.get(key))
      .catch(() => null);
    this.count(cached !== null);
    if (cached !== null) {
      return deserialize(Buffer.from(cached, 'base64')) as T;
    }

    // Concurrent misses of one instance share the query.
    const running = this.loading.get(key);
    if (running) return running as Promise<T>;
    const loaded = this.loadAndStore(key, entry, load).finally(() =>
      this.loading.delete(key),
    );
    this.loading.set(key, loaded);
    return loaded;
  }

  async invalidate(namespace: string): Promise<void> {
    // If this fails the entries live until their TTL.
    await this.redis
      .run((client) => client.incr(this.versionKey(namespace)))
      .catch(() => {
        this.logger.warn(`Cache "${namespace}" was not invalidated.`);
      });
  }

  private async loadAndStore<T>(
    key: string,
    { ttlSeconds, keep }: CacheEntry,
    load: () => Promise<T>,
  ): Promise<T> {
    const value = await load();
    if (keep && !(await keep())) return value;
    const ttl = Math.ceil(ttlSeconds * 1_000 * (1 - Math.random() * JITTER));
    await this.redis
      .run((client) =>
        client.set(key, serialize(value).toString('base64'), {
          expiration: { type: 'PX', value: ttl },
        }),
      )
      .catch(() => null);
    return value;
  }

  private async versionedKey({ namespace, key }: CacheEntry): Promise<string> {
    const version = await this.redis.run((client) =>
      client.get(this.versionKey(namespace)),
    );
    const digest = createHash('sha256').update(key).digest('hex');
    return `${this.prefix}cache:${namespace}:${version ?? '0'}:${digest}`;
  }

  private versionKey(namespace: string): string {
    return `${this.prefix}cache-version:${namespace}`;
  }

  private count(hit: boolean): void {
    if (hit) this.hits += 1;
    else this.misses += 1;
    if ((this.hits + this.misses) % STATS_EVERY !== 0) return;
    this.logger.log(`Cache hits ${this.hits}, misses ${this.misses}.`);
  }
}
