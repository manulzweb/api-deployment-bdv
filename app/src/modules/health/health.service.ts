import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { describeError } from '../../common/utils/error-details.js';
import { DatabaseProbeDao } from './dao/database-probe.dao.js';
import type { HealthResponseDto } from './dto/health-response.dto.js';

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(private readonly database: DatabaseProbeDao) {}

  /** 503 while PostgreSQL does not answer. */
  async ready(): Promise<HealthResponseDto> {
    try {
      await this.database.ping();
    } catch (error) {
      this.logger.error(`Database not ready: ${describeError(error)}`);
      throw new ServiceUnavailableException('The database is not available.');
    }
    return this.check();
  }

  /** Liveness only: it does not query PostgreSQL or Redis. */
  check(): HealthResponseDto {
    return { status: 'ok' };
  }
}
