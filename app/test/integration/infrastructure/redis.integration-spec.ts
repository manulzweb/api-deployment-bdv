// Real Redis and PostgreSQL: the Lua scripts, the fallbacks and the ACL of the
// compose cannot be shown in memory.
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuthUser } from '../../../src/common/decorators/auth-user.js';
import type { DatabasePool } from '../../../src/database/database-pool.js';
import { PrismaService } from '../../../src/database/prisma.service.js';
import { FallbackAttemptLimiter } from '../../../src/database/redis/fallback-attempt-limiter.js';
import { PostgresAttemptLimiter } from '../../../src/database/redis/postgres-attempt-limiter.js';
import { RedisAttemptLimiter } from '../../../src/database/redis/redis-attempt-limiter.js';
import { RedisAuthContextCache } from '../../../src/database/redis/redis-auth-context-cache.js';
import { RedisConnection } from '../../../src/database/redis/redis-connection.js';
import { RedisReadCache } from '../../../src/database/redis/redis-read-cache.js';
import { RedisThrottlerStorage } from '../../../src/database/redis/redis-throttler-storage.js';
import { PrismaImportOperationDao } from '../../../src/modules/beneficiaries/dao/prisma-import-operation.dao.js';
import { runPrismaCli } from '../../helpers/prisma-cli.js';

const WINDOW = { windowSeconds: 60, limit: 3 };
const password = randomBytes(16).toString('hex');

describe('Redis and its fallbacks (integration)', () => {
  let database: StartedTestContainer;
  let redis: StartedTestContainer;
  let prisma: PrismaService;
  let pool: pg.Pool;
  let connection: RedisConnection;
  /** Nothing listens here: the same as Redis being down. */
  const down = new RedisConnection('down', 'redis://127.0.0.1:1');

  beforeAll(async () => {
    [database, redis] = await Promise.all([
      new GenericContainer('postgres:16-alpine')
        .withEnvironment({ POSTGRES_PASSWORD: password })
        .withExposedPorts(5432)
        .withWaitStrategy(
          Wait.forLogMessage(
            'database system is ready to accept connections',
            2,
          ),
        )
        .start(),
      new GenericContainer('redis:7.4-alpine')
        // The user of deploy/compose/docker-compose.dev.yml.
        .withCommand([
          'redis-server',
          ...['--user', 'default', 'off'],
          ...['--user', 'bdv', 'on', `>${password}`, '~bdv:*'],
          ...['+@all', '-@dangerous'],
        ])
        .withExposedPorts(6379)
        .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
        .start(),
    ]);
    const databaseUrl = `postgres://postgres:${password}@${database.getHost()}:${database.getMappedPort(5432)}/postgres`;
    runPrismaCli(['migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: databaseUrl },
    });
    pool = new pg.Pool({ connectionString: databaseUrl });
    prisma = new PrismaService(pool as DatabasePool);
    connection = new RedisConnection(
      'test',
      `redis://bdv:${password}@${redis.getHost()}:${redis.getMappedPort(6379)}`,
    );
    await connection.connect();
  }, 180_000);

  afterAll(async () => {
    await connection?.close();
    await down.close();
    await prisma?.$disconnect();
    await pool?.end();
    await Promise.all([database?.stop(), redis?.stop()]);
  });

  it('denies administrative and destructive commands', async () => {
    await expect(
      connection.run((client) => client.flushAll()),
    ).rejects.toThrow();
    await expect(
      connection.run((client) => client.keys('*')),
    ).rejects.toThrow();
  });

  it.each([
    ['Redis', () => new RedisAttemptLimiter(connection, 'bdv:test:')],
    ['PostgreSQL', () => new PostgresAttemptLimiter(prisma)],
  ])('counts attempts in a sliding window in %s', async (_name, create) => {
    const limiter = create();
    const key = `login:${randomUUID()}`;

    const results = await Promise.all(
      Array.from({ length: 6 }, () => limiter.hit(key, WINDOW)),
    );

    expect(results.filter(({ allowed }) => allowed)).toHaveLength(3);
    expect((await limiter.hit(key, WINDOW)).retryAfterSeconds).toBeGreaterThan(
      0,
    );
    await limiter.release(key);
    expect((await limiter.hit(key, WINDOW)).allowed).toBe(true);
    await limiter.reset(key);
    expect((await limiter.hit(key, WINDOW)).count).toBe(1);
  });

  it('keeps the login limit in PostgreSQL while Redis is down', async () => {
    const limiter = new FallbackAttemptLimiter(
      new RedisAttemptLimiter(down, 'bdv:test:'),
      new PostgresAttemptLimiter(prisma),
    );
    const key = `login:${randomUUID()}`;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect((await limiter.hit(key, WINDOW)).allowed).toBe(true);
    }

    expect((await limiter.hit(key, WINDOW)).allowed).toBe(false);
  });

  it('shares the request counter between instances', async () => {
    const fallback = {
      increment: () => Promise.reject(new Error('unused')),
    };
    const [first, second] = [1, 2].map(
      () => new RedisThrottlerStorage(connection, 'bdv:test:', fallback),
    );
    const key = randomUUID();

    await first!.increment(key, 60_000, 1, 0, 'default');
    const record = await second!.increment(key, 60_000, 1, 0, 'default');

    expect(record).toMatchObject({ totalHits: 2, isBlocked: true });
  });

  it('serves a read from the cache until it is invalidated', async () => {
    const cache = new RedisReadCache(connection, 'bdv:test:');
    const entry = { namespace: 'n', key: randomUUID(), ttlSeconds: 60 };
    let loads = 0;
    const load = () => Promise.resolve({ value: ++loads, at: new Date(0) });

    await cache.getOrLoad(entry, load);
    expect(await cache.getOrLoad(entry, load)).toEqual({
      value: 1,
      at: new Date(0),
    });

    await cache.invalidate('n');
    expect((await cache.getOrLoad(entry, load)).value).toBe(2);
  });

  it('drops a session when the user changes, also mid read', async () => {
    const cache = new RedisAuthContextCache(connection, 'bdv:test:');
    const user = { id: randomUUID(), role: 'ADMIN' } as AuthUser;
    const expires = new Date(Date.now() + 60_000);

    await (await cache.lookup(user.id, 's')).store(user, expires);
    expect((await cache.lookup(user.id, 's')).user).toEqual(user);

    const readBeforeTheChange = await cache.lookup(user.id, 'other');
    await cache.changing(user.id);
    await readBeforeTheChange.store(user, expires);

    expect((await cache.lookup(user.id, 's')).user).toBeNull();
    expect((await cache.lookup(user.id, 'other')).user).toBeNull();
  });

  it('never keeps a session past its expiry', async () => {
    const cache = new RedisAuthContextCache(connection, 'bdv:test:');
    const user = { id: randomUUID() } as AuthUser;

    // Well in the past: Redis compares it with its own clock, which may differ
    // from the host's by some milliseconds.
    const expired = new Date(Date.now() - 5_000);
    await (await cache.lookup(user.id, 's')).store(user, expired);

    expect((await cache.lookup(user.id, 's')).user).toBeNull();
  });

  it('reserves an import key once, whoever asks first', async () => {
    const operations = new PrismaImportOperationDao(prisma);
    const key = { scope: 'global', userId: 'u', key: randomUUID() };

    const both = await Promise.all([
      operations.reserve(key, 'hash'),
      operations.reserve(key, 'hash'),
    ]);
    expect(both.filter(({ created }) => created)).toHaveLength(1);

    const [{ operation }] = both;
    await operations.fail(operation.id);
    const failed = (await operations.reserve(key, 'hash')).operation;
    expect(await operations.takeOver(failed)).toBe(true);
    expect(await operations.takeOver(failed)).toBe(false);
  });
});
