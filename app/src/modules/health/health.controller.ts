import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/index.js';
import type { HealthResponseDto } from './dto/health-response.dto.js';
import { HealthService } from './health.service.js';
import { healthResponseSchema } from './schemas/health-response.schema.js';

/** Served at `/health`, outside the API prefix and version (see app.setup.ts). */
@ApiTags('Health')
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
}
