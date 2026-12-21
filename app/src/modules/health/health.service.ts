import {
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { RedisConnection } from '../../database/redis/redis-connection.js';
import { REDIS, type Redis } from '../../database/redis/redis.module.js';
import { describeError } from '../../common/utils/error-details.js';
import { DatabaseProbeDao } from './dao/database-probe.dao.js';
import type { HealthResponseDto } from './dto/health-response.dto.js';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly database: DatabaseProbeDao,
    @Optional() @Inject(REDIS) private readonly redis?: Redis,
  ) {}

  /** 503 while PostgreSQL does not answer; a Redis down only degrades. */
  async ready(): Promise<HealthResponseDto> {
    try {
      await this.database.ping();
    } catch (error) {
      this.logger.error(`Database not ready: ${describeError(error)}`);
      throw new ServiceUnavailableException('The database is not available.');
    }
    return {
      ...this.check(),
      redis: {
        cache: stateOf(this.redis?.cache),
        security: stateOf(this.redis?.security),
      },
    };
  }

  /** Liveness only: it does not query PostgreSQL or Redis. */
  check(): HealthResponseDto {
    return { status: 'ok' };
  }
}

function stateOf(connection: RedisConnection | null | undefined) {
  if (!connection) return 'disabled';
  return connection.healthy ? 'up' : 'down';
}
