import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import pg from 'pg';

/**
 * The one connection pool of the public Prisma client and of every tenant
 * client, so the number of connections does not grow with the number of IES.
 * It closes on application shutdown, after the Prisma clients disconnect in
 * onModuleDestroy. better-auth keeps its own pool.
 */
@Injectable()
export class DatabasePool extends pg.Pool implements OnApplicationShutdown {
  private readonly logger = new Logger(DatabasePool.name);

  constructor(config: ConfigService) {
    super({ connectionString: config.getOrThrow<string>('DATABASE_URL') });
    // Every Prisma client (public and one per IES) adds an error listener.
    this.setMaxListeners(0);
    this.on('error', (error) =>
      this.logger.error(`Idle database connection failed: ${error.message}`),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.end();
    this.logger.log('Database pool closed.');
  }
}
