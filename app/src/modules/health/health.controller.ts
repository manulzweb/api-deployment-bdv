import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from '../../common/decorators/index.js';
import type { HealthResponseDto } from './dto/health-response.dto.js';
import { HealthService } from './health.service.js';
import { healthResponseSchema } from './schemas/health-response.schema.js';

/** Served at `/health`, outside the API prefix and version (see app.setup.ts). */
@ApiTags('Health')
// Load balancer probes must never use up the rate limit of real clients.
@SkipThrottle()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @Public()
  @ApiOperation({
    summary: 'Check that the API is running',
    description: 'Public liveness check. It does not query the database.',
  })
  @ApiOkResponse({
    description: 'The API is running.',
    standardSchema: healthResponseSchema,
  })
  check(): HealthResponseDto {
    return this.healthService.check();
  }

  @Get('ready')
  @Public()
  @ApiOperation({
    summary: 'Check that the API can serve requests',
    description:
      'Public readiness check. It queries PostgreSQL and reports Redis, which never makes it fail.',
  })
  @ApiOkResponse({
    description: 'The API and its database answer.',
    standardSchema: healthResponseSchema,
  })
  @ApiServiceUnavailableResponse({ description: 'PostgreSQL does not answer.' })
  ready(): Promise<HealthResponseDto> {
    return this.healthService.ready();
  }
}
