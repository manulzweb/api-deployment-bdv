import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';

/**
 * Bounded waits: a saturated pool fails fast instead of queueing requests
 * forever, and no query holds a connection longer than the statement timeout.
 */
export function poolLimits(max?: string): pg.PoolConfig {
  return {
    max: Number(max) || 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 15_000,
  };
}

/**
 * A pool that survives a restart of PostgreSQL. A lost connection emits an
 * `error`, and Node ends the process when nobody listens to it. The pool drops
 * that connection and opens another one for the next query. It closes on
 * application shutdown.
 */
export class ResilientPool extends pg.Pool implements OnApplicationShutdown {
  private readonly logger: Logger;

  constructor(name: string, config: pg.PoolConfig) {
    super(config);
    this.logger = new Logger(name);
    // Idle or in use: the pool itself only listens to the idle ones.
    this.on('connect', (client) =>
      client.on('error', (error) =>
        this.logger.error(`Database connection lost: ${error.message}`),
      ),
    );
    // The pool repeats the error of an idle connection, already logged above.
    this.on('error', () => undefined);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.end();
    this.logger.log('Database pool closed.');
  }
}

/**
 * The one connection pool of the public Prisma client and of every tenant
 * client, so the number of connections does not grow with the number of IES.
 * It closes after the Prisma clients disconnect in onModuleDestroy. better-auth
 * keeps its own pool.
 */
@Injectable()
export class DatabasePool extends ResilientPool {
  constructor(config: ConfigService) {
    super(DatabasePool.name, {
      connectionString: config.getOrThrow<string>('DATABASE_URL'),
      ...poolLimits(config.get<string>('DB_POOL_MAX')),
    });
    // Every Prisma client (public and one per IES) adds an error listener.
    this.setMaxListeners(0);
  }
}
