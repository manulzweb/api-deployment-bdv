import { Injectable } from '@nestjs/common';
import type { HealthResponseDto } from './dto/health-response.dto.js';

@Injectable()
export class HealthService {
  /** Liveness only: it does not query PostgreSQL or Redis. */
  check(): HealthResponseDto {
    return { status: 'ok' };
  }
}
